'use strict';
/* Bedienung für Text: Eingabefeld mit Marke auf der Zeichenfläche, Formatierung für die Auswahl, verkettete Rahmen, Palette */
const TEXTP = [...RUNKEYS, ...PARAKEYS];
/* Kopien direkt hinter die Originale setzen. G = [{id, o}], danach zeigen die Einträge auf die Kopien */
function copyNext(G) { const C = dupAll(G.map(g => g.o)); ui.sel = G.map((g, i) => { const f = find(g.id), c = C[i]; f.items.splice(f.items.indexOf(f.it) + 1, 0, c); g.id = c.id; g.o = clone(c); return c.id; }); }
const textsOf = () => tedId ? [find(tedId)?.it].filter(Boolean) : targets().filter(i => i.type === 'text');

/* ---------- Texteingabe ---------- */
const ted = $('#ted'), ta = $('#ta');
let tedId = null, tedAt = null, tedPend = null, tedRec = null, tedSeen = '';
function editText(it, at) {
  const h = headOf(it) || it; tedId = h.id; tedAt = it.id; tedPend = null; ta.value = h.text; ta.lang = h.hy || 'de'; ta.spellcheck = ui.spell !== false; ted.hidden = false; placeTed(); ta.focus({ preventScroll: true });
  if (at && !h.path && h.text) { const i = textIndex(textLayout(it).lines, ap(inv(it.m), at.x, at.y)); ta.setSelectionRange(i, i); } else ta.select(); redraw(); panels();
}
function placeTed() { const f = tedAt && find(tedAt); if (!f) return; const b = bounds(f.it), s = vrTed(b); ted.style.left = clamp(s.x, 4, Math.max(4, sz.w - 290)) + 'px'; ted.style.top = clamp(s.y + 14, 4, Math.max(4, sz.h - 150)) + 'px'; }
function endText() {
  if (!tedId) return; const f = find(tedId); ted.hidden = true; tedId = tedAt = tedPend = null; tedSeen = ''; if (document.activeElement === ta) ta.blur();
  if (f && !f.it.text.trim() && !f.it.chain) { removeIds([f.it.id]); ui.sel = []; } else if (f) ui.lastText = { font: f.it.font, style: f.it.style, size: f.it.size }; commit();
}
/* Markierter Bereich, null = ganzer Text */
const tedRange = () => { if (!tedId) return null; const a = ta.selectionStart, b = ta.selectionEnd; return a === b || !a && b >= ta.value.length ? null : [a, b]; };
const tedCaret = () => tedId && ta.selectionStart === ta.selectionEnd && ta.value.length ? ta.selectionStart : null;
/* Formatierung an der Marke oder am Anfang der Auswahl */
function tedLook() { const it = tedId && find(tedId)?.it; if (!it) return null; const a = ta.selectionStart, c = a === ta.selectionEnd, s = spansOf(it).find(q => c && a ? a > q.a && a <= q.b : a >= q.a && a < q.b) || spansOf(it)[0]; return { ...it, ...(it.paras?.[paraAt(it, a)] || {}), color: undefined, ...s.o, ...(tedPend?.at === a ? tedPend.o : {}) }; }
function tedSync(R) { const it = tedId && find(tedId)?.it; if (!it) return; const a = R ? R[0] : ta.selectionStart, b = R ? R[1] : ta.selectionEnd; if (ta.value !== it.text) { ta.value = it.text; ta.setSelectionRange(a, b); } }
/* Eigenschaft auf Auswahl, Marke oder ganzen Text anwenden */
function applyText(it, key, v) {
  const R = tedRange(), c = tedCaret(); if (PARAKEYS.includes(key)) return R ? setPara(it, R[0], R[1], key, v) : c !== null ? setPara(it, c, c, key, v) : setPara(it, null, null, key, v);
  if (c !== null) { if (tedPend?.at !== c) tedPend = { at: c, o: {} }; tedPend.o[key] = v; if (key === 'font') { const st = tedLook().style; if (!FONTS[v]?.[st]) tedPend.o.style = Object.keys(FONTS[v] || { Regular: 1 })[0]; } hint = 'Gilt für den nächsten getippten Text'; toast('Gilt für den Text, der jetzt getippt wird. Für vorhandenen Text bitte zuerst markieren.'); return; }
  const [a, b] = R || [null, null]; setRun(it, a, b, key, v); if (key === 'font') { delete it.fhfont; if (JSON.stringify(it).includes('"gid"')) setRun(it, a, b, 'gid', undefined); for (const s of spansOf(it)) if (s.b > (a ?? 0) && s.a < (b ?? 1e9)) { const st = s.o.style || it.style; if (!FONTS[v]?.[st]) setRun(it, Math.max(s.a, a ?? 0), Math.min(s.b, b ?? 1e9), 'style', Object.keys(FONTS[v] || { Regular: 1 })[0]); } }
}
/* Füllfarbe: true, wenn nur markierte Zeichen betroffen waren */
function textColor(c) { const L = textsOf(); if (tedId && (tedRange() || tedCaret() !== null)) { if (c === null) toast('Einzelne Zeichen brauchen eine Farbe'); else L.forEach(i => applyText(i, 'color', c)); return true; } for (const i of L) if (i.runs) putSpans(i, spansOf(i).map(s => { const { color, ...o } = s.o; void color; return { ...s, o }; })); return false; }

ta.addEventListener('beforeinput', () => { tedRec = { a: ta.selectionStart, b: ta.selectionEnd, v: ta.value }; });
ta.addEventListener('input', () => {
  const it = find(tedId)?.it; if (!it) return; const s = ta.value, r = tedRec; tedRec = null; const ins = r && r.v === it.text ? s.slice(r.a, Math.max(r.a, s.length - (r.v.length - r.b))) : null;
  if (ins !== null && r.v.slice(0, r.a) + ins + r.v.slice(r.b) === s) { spliceText(it, r.a, r.b, ins); if (ins && tedPend?.at === r.a) for (const k in tedPend.o) setRun(it, r.a, r.a + ins.length, k, tedPend.o[k]); } else newText(it, s);
  if (tedPend) tedPend = null; for (const [f, st] of fontsOf(it)) if (!pick(f, st).font) loadFont(f, st); redraw();
});
const typeIn = s => { ta.focus(); if (!document.execCommand('insertText', false, s)) { const a = ta.selectionStart, b = ta.selectionEnd; ta.setRangeText(s, a, b, 'end'); spliceText(find(tedId).it, a, b, s); redraw(); } };
ta.addEventListener('keydown', e => {
  e.stopPropagation(); const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(); if (e.key === 'Escape' || e.key === 'Enter' && c) { e.preventDefault(); return endText(); }
  if (e.key === 'Tab' && !e.shiftKey && !c && !e.altKey) { e.preventDefault(); return typeIn('\t'); } if (c && !e.shiftKey && !e.altKey && 'biu'.includes(k)) { e.preventDefault(); if (k === 'u') cmd.textFlag('ul'); else cmd.textStyle(k === 'b' ? 'Bold' : 'Italic'); }
});
document.addEventListener('selectionchange', () => { if (!tedId || document.activeElement !== ta) return; redraw(); const l = JSON.stringify([ta.selectionStart === ta.selectionEnd, { ...tedLook(), text: 0, runs: 0, paras: 0 }]); if (l !== tedSeen) { tedSeen = l; panels(); } });
$('#tedok').onclick = endText;

/* Klicken und Ziehen im bearbeiteten Text setzt Marke und Auswahl */
function textSpot(q) { const h = find(tedId)?.it; if (!h || h.path) return null; for (const f of chainOf(h)) { const p = ap(inv(f.m), q.p.x, q.p.y), r = textLayout(f); if (inside(grow(r.box, 4 / view.z), p)) return { f, i: r.lines.length ? textIndex(r.lines, p) : h.text.length }; } return null; }
const TEDT = { down() { }, drag(e) { const s = textSpot(e); if (s && D) { ta.setSelectionRange(Math.min(s.i, D.a), Math.max(s.i, D.a)); redraw(); } }, up() { D = null; } };
function textDown(e) { const s = textSpot(ev(e)); if (!s) return false; e.preventDefault(); stage.setPointerCapture(e.pointerId); const a = e.shiftKey ? (s.i < ta.selectionStart ? ta.selectionEnd : ta.selectionStart) : s.i; D = { k: 'ted', a }; active = TEDT; hint = ''; tedPend = null; ta.focus({ preventScroll: true }); ta.setSelectionRange(Math.min(a, s.i), Math.max(a, s.i)); redraw(); return true; }
function textWord() { const t = ta.value, w = c => c && /[\p{L}\p{N}\u00ad]/u.test(c); let a = ta.selectionStart, b = a; while (w(t[a - 1])) a--; while (w(t[b])) b++; ta.setSelectionRange(a, b); redraw(); }
function tedOverlay() {
  const h = tedId && find(tedId)?.it; if (!h || h.path) return ''; const r = textAll(h), F = chainOf(h), a = ta.selectionStart, b = ta.selectionEnd, L = r.all || []; if (!L.length) return '';
  if (a === b) { if (r.over && a >= r.rest) return ''; const l = L[caretLine(r, a)], f = F[l.fr], x = caretX(l, a), fm = l.vm ? mul(f.m, l.vm) : f.m, p = ap(fm, x, l.y - l.asc), q = ap(fm, x, l.y + l.desc); return OL.line(p, q, 'car'); }
  return L.filter(l => l.b > a && l.a < b).map(l => { if (l.vis) return l.vis.filter(g => g.i >= a && g.i < b).map(g => OL.path(tfSubs(F[l.fr].m, tfSubs(mT(g.x, l.y - l.asc), rectSubs(Math.max(.1, g.r - g.x), l.asc + l.desc, [0, 0, 0, 0]))), 'selh')).join(''); const g = l.gl[l.gl.length - 1], end = g ? g.r : l.x + 2, x0 = a <= l.a ? l.x : caretX(l, a), x1 = b >= l.b ? Math.max(end, x0 + 2) : caretX(l, b); return OL.path(tfSubs(l.vm ? mul(F[l.fr].m, l.vm) : F[l.fr].m, tfSubs(mT(x0, l.y - l.asc), rectSubs(Math.max(.1, x1 - x0), l.asc + l.desc, [0, 0, 0, 0]))), 'selh'); }).join('');
}

/* ---------- Rahmen und Ketten auf der Zeichenfläche ---------- */
const colLines = it => { if (!(it.cols > 1) || !it.w || it.vert) return ''; const w = colW(it), g = it.gut ?? 12, b = textLayout(it).box, S0 = []; for (let i = 1; i < it.cols; i++) for (const x of [i * (w + g) - g, i * (w + g)]) S0.push({ closed: false, pts: [P(x, b.y), P(x, b.y + b.h)] }); return OL.path(tfSubs(it.m, S0)); };
const linkSpot = it => { const b = textLayout(it).box, p = ap(it.m, b.x + b.w, b.y + b.h), s = toS(p.x, p.y); return { x: s.x + 13, y: s.y - 16 }; };
const framed = () => S().filter(i => i.type === 'text' && !i.path && (i.w || i.area) && !i.lock);
const frameState = it => { const h = headOf(it) || it, L = chainOf(h), last = L[L.length - 1].id === it.id; return { h, L, last, next: L[L.findIndex(f => f.id === it.id) + 1], over: last && !!textAll(h).over }; };
function linkBoxAt(e) { return framed().find(i => { const s = linkSpot(i); return Math.abs(s.x - e.sx) < 8 && Math.abs(s.y - e.sy) < 8; }) || null; }
function linkOverlay() {
  if (tedId) return ''; return framed().map(i => { const s = linkSpot(i), q = frameState(i); let r = `<rect x="${s.x - 5.5}" y="${s.y - 5.5}" width="11" height="11" class="lk${q.over ? ' over' : ''}"><title>${q.over ? 'Der Text passt nicht ganz. Klicken macht den Rahmen passend, Ziehen verkettet ihn.' : 'Ziehen verkettet den Text mit einem weiteren Rahmen'}</title></rect>`; if (q.over) r += `<path d="M${s.x - 3} ${s.y}H${s.x + 3}M${s.x} ${s.y - 3}V${s.y + 3}" class="lkp"/>`; else if (q.next) r += `<path d="M${s.x - 2} ${s.y - 3}L${s.x + 2.5} ${s.y}L${s.x - 2} ${s.y + 3}" class="lkp"/>`; q.L.forEach((f, k) => { const n = q.L[k + 1]; if (!n) return; const a = linkSpot(f), b = textLayout(n).box, p = ap(n.m, b.x, b.y), t = toS(p.x, p.y); r += `<path d="M${a.x} ${a.y}L${t.x} ${t.y}" class="lkl"/>`; }); return r; }).join('');
}
const newFrame = (it, o) => { const h = headOf(it) || it; return mk('text', { text: '', font: h.font, style: h.style, size: h.size, lead: h.lead, track: 0, align: 'l', hs: 100, ...o }, clone(h.attrs)); };
const areaFrame = (it, p) => { const L = geo(p).filter(s => s.closed); return L.length ? newFrame(it, { area: clone(L), m: mT(0, 0) }) : null; };
function linkDrop(d, e) {
  hint = ''; const it = find(d.it.id)?.it; if (!it) return redraw(); if (!d.on) { if (frameState(it).over) cmd.fitFrame([it]); return redraw(); }
  const f = find(it.id), src = bounds(it), t = hitTest(e, true); let n = null; if (t?.type === 'text' && t.id !== it.id) { if (linkText(it, t)) { ui.sel = [t.id]; commit(); } return redraw(); }
  if (t && t.id !== it.id && isLeaf(t) && t.type !== 'text' && t.type !== 'image') { const b = bounds(t); if (!inside(b, { x: src.x, y: src.y }) || !inside(b, { x: src.x + src.w, y: src.y + src.h })) n = areaFrame(it, t); }
  if (!n) { if (inside(src, e.p)) return redraw(); const b = textLayout(it).box; n = newFrame(it, { w: b.w, h: b.h, m: [...it.m.slice(0, 4), e.s.x, e.s.y] }); } const at = find(t?.id && n.area ? t.id : it.id) || f; at.items.splice(at.items.indexOf(at.it) + 1, 0, n); if (!linkText(it, n)) removeIds([n.id]); else ui.sel = [n.id]; commit();
}

/* ---------- Befehle ---------- */
const TEXTCMD = {
  linkFrames() { const s = S(), T0 = s.filter(i => i.type === 'text'), P0 = s.filter(i => i.type !== 'text' && isLeaf(i) && i.type !== 'image'); if (!T0.length || T0.length + P0.length < 2) return toast('Bitte einen Text und weitere Rahmen oder geschlossene Formen auswählen'); for (const p of P0) { const n = areaFrame(T0[0], p); if (!n) continue; const f = find(p.id); f.items.splice(f.items.indexOf(p) + 1, 0, n); T0.push(n); } T0.sort((a, b) => !!b.text - !!a.text || 0); for (let i = 1; i < T0.length; i++) { const L = chainOf(headOf(T0[0]) || T0[0]); if (!L.includes(T0[i])) linkText(L[L.length - 1], T0[i]); } ui.sel = T0.map(i => i.id); commit(); },
  unlinkFrames() { const L = [...new Set(S().filter(i => i.chain || i.link).map(i => headOf(i) || i))]; if (!L.length) return toast('Hier ist kein verketteter Rahmen ausgewählt'); L.forEach(splitChain); commit(); },
  fitFrame(L = framed()) { if (!Array.isArray(L) || !L.length) return toast('Bitte einen Textrahmen auswählen'); for (const it of L) { if (it.area) { toast('Der Rahmen folgt einer Form. Bitte die Form vergrößern oder den Text verketten.'); continue; } const q = frameState(it); if (q.L.length < 2) { delete it.h; continue; } if (!q.last) { toast('Nur der letzte Rahmen einer Kette lässt sich anpassen'); continue; } let lo = 1, hi = Math.max(20, it.h || 20), n = 0; const over = h => { it.h = h; return textAll(q.h).over; }; while (over(hi) && n++ < 24) { lo = hi; hi *= 1.6; } for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; over(m) ? lo = m : hi = m; } it.h = hi; } commit(); },
  async wrap() { const s = S().filter(i => i.type !== 'text' || i.w || i.area); if (!s.length) return toast('Bitte das Objekt auswählen, um das der Text fließen soll'); const v = await form('Text umfließen lassen', [['on', 'Text fließt um das Objekt', 'check', true], ['d', `Abstand (${doc.unit})`, 'number', +((s[0].wo ?? 8.5) / UNITS[doc.unit]).toFixed(2)]]); if (!v) return; let sub = false; s.forEach(i => { if (find(i.id).parent) { sub = true; return; } if (v.on) i.wo = Math.max(0, v.d * UNITS[doc.unit]); else delete i.wo; }); if (sub) toast('In einer Gruppe bitte die ganze Gruppe auswählen'); commit(); },
  textStyle(k) { const L = textsOf(); if (!L.length) return toast('Bitte einen Text auswählen'); const on = !(tedLook() || L[0]).style.includes(k); let miss = false; for (const it of L) { const R = tedRange(), c = tedCaret(), nx = (f, s) => { const b = k === 'Bold' ? on : /Bold/.test(s), i = k === 'Italic' ? on : /Italic|Oblique/.test(s), F = Object.keys(FONTS[f] || {}), w = F.find(n => /Bold/.test(n) === b && /Italic|Oblique/.test(n) === i && (b || i || /Regular|Normal|Book/.test(n))) || (!b && !i && F.find(n => !/Bold|Italic|Oblique/.test(n))); if (!w) miss = true; return w || s; }; if (c !== null) { const q = tedLook(); applyText(it, 'style', nx(q.font, q.style)); continue; } for (const s of spansOf(it)) { const a = Math.max(s.a, R ? R[0] : 0), b = Math.min(s.b, R ? R[1] : 1e9); if (b > a || !it.text) setRun(it, a, b, 'style', nx(s.o.font || it.font, s.o.style || it.style)); } } if (miss) toast(`Diese Schrift hat keinen Schnitt „${k === 'Bold' ? 'Fett' : 'Kursiv'}“`); commit(); },
  textFlag(k) { const L = textsOf(); if (!L.length) return toast('Bitte einen Text auswählen'); const v = !(tedLook() || L[0])[k]; L.forEach(i => applyText(i, k, v)); commit(); },
  tabStops() { const L = textsOf(); if (!L.length) return toast('Bitte einen Text auswählen'); ui.tabA = 'obj'; $('#app').classList.add('dk'); if (!(tedLook() || L[0]).tabs?.length) TEXTACT.tabadd(); commit(); },
  async hyphens() { const L = textsOf(); if (!L.length) return toast('Bitte einen Text auswählen'); const v = await form('Silbentrennung', [['hy', 'Sprache', LANGS, L[0].hy || 'de']]); if (!v) return; L.forEach(i => applyText(i, 'hy', v.hy)); if (tedId) ta.lang = v.hy || 'de'; commit(); },
  softHyphen() { if (!tedId) return toast('Bitte zuerst in den Text klicken, an die Stelle, an der getrennt werden darf'); typeIn('\u00ad'); },
  spell() { ui.spell = ui.spell === false; ta.spellcheck = ui.spell; toast(ui.spell ? 'Der Browser unterstreicht unbekannte Wörter im Textfeld' : 'Rechtschreibprüfung ist aus'); }
};

/* ---------- Palette ---------- */
const TABT = { l: 'links', c: 'zentriert', r: 'rechts', d: 'am Komma' }, TABL = { '': 'leer', '.': 'Punkte', _: 'Linie', '-': 'Striche' };
const curTabs = () => clone((tedLook() || textsOf()[0])?.tabs || []);
const putTabs = T => { T.sort((a, b) => a.p - b.p); textsOf().forEach(i => applyText(i, 'tabs', T)); };
const TEXTACT = { tabadd: () => { const T = curTabs(); T.push({ p: (T.length ? Math.max(...T.map(t => t.p)) : 0) + 20 * UNITS.mm, t: 'l' }); putTabs(T); }, tabdel: i => { const T = curTabs(); T.splice(+i, 1); putTabs(T); }, link: () => cmd.linkFrames(), unlink: () => cmd.unlinkFrames(), fit: () => cmd.fitFrame(), tb: () => cmd.textStyle('Bold'), ti: () => cmd.textStyle('Italic') };
function textPanel(f) {
  const h = headOf(f) || f, t = tedLook() || h, sel = (o, v) => Object.entries(o).map(([k, n]) => `<option value="${k}"${k === (v || '') ? ' selected' : ''}>${n}</option>`).join(''); const R = tedRange(), mixed = !tedId && h.runs; let s = `<section>${tedId && ta.value ? `<p class="note">${R ? 'Gilt für die markierten Zeichen.' : tedCaret() === null ? 'Gilt für den ganzen Text.' : 'Zeichen gelten für neuen Text, Absatzwerte für diesen Absatz.'}</p>` : mixed ? '<p class="note">Gemischt formatiert. Einzelne Stellen: Doppelklick auf den Text, dann markieren.</p>' : ''}`;
  s += fmtSelects() + fSel('Schrift', 'font', t.font, Object.fromEntries(Object.keys(FONTS).sort().map(n => [n, n]))) + fSel('Schnitt', 'style', t.style, Object.fromEntries(Object.keys(FONTS[t.font] || FONTS.Inter).map(k => [k, { Regular: 'Normal', Bold: 'Fett', Italic: 'Kursiv', 'Bold Italic': 'Fett kursiv' }[k] || k])));
  s += `<div class="g2">${fNum('Größe pt', 'size', t.size, { min: 1, max: 2000 })}${fNum('Zeile', 'lead', t.lead, { min: .3, max: 5 })}${fNum('Laufweite', 'track', t.track || 0)}${fNum('Breite %', 'hs', t.hs ?? 100, { min: 10, max: 400 })}</div>${fNum('Grundlinie', 'shift', t.shift || 0)}<div class="ckr">${fChk('Großbuchstaben', 'caps', t.caps)}${fChk('Unterstrichen', 'ul', t.ul)}${fChk('Durchgestrichen', 'so', t.so)}</div>${f.path ? fRng('Lage am Pfad %', 'off', f.off || 0, -100, 100) : ''}<div class="bt">${btn('Text bearbeiten', 'edtext')}${btn('Fett', 'tb')}${btn('Kursiv', 'ti')}</div>${feinPanel(t, f)}</section>`;
  s += `<section><h3>Absatz</h3>${fSel('Satz', 'align', t.align, { l: 'linksbündig', c: 'zentriert', r: 'rechtsbündig', j: 'Blocksatz' })}${absatzPanel(t, f)}`; if (!f.path) { s += `<div class="g2">${fNum('Erste Zeile', 'ind', t.ind || 0, { t: 'len' })}${fNum('Links', 'ml', t.ml || 0, { t: 'len' })}${fNum('Rechts', 'mr', t.mr || 0, { t: 'len' })}<span></span>${fNum('Davor', 'sb', t.sb || 0, { t: 'len' })}${fNum('Danach', 'sa', t.sa || 0, { t: 'len' })}</div>${fSel('Silbentrennung', 'hy', t.hy || '', LANGS)}<div class="hd2"><h3>Tabulatoren</h3>${btn('+ Tab', 'tabadd')}</div>${(t.tabs || []).map((q, i) => `<div class="tabr"><input id="tabp${i}" data-act="tabp" data-i="${i}" inputmode="decimal" value="${nf(q.p / UNITS[doc.unit])}" aria-label="Position in ${doc.unit}"><select id="tabt${i}" data-act="tabt" data-i="${i}" aria-label="Ausrichtung">${sel(TABT, q.t)}</select><select id="tabl${i}" data-act="tabl" data-i="${i}" aria-label="Füllzeichen">${sel(TABL, q.l)}</select>${btn('×', 'tabdel:' + i, 'Tabulator entfernen')}</div>`).join('')}`; } s += '</section>';
  if (f.w || f.area) { const q = frameState(f), one = q.L.length < 2; s += `<section><h3>Rahmen${one ? '' : ` ${q.L.findIndex(x => x.id === f.id) + 1} von ${q.L.length}`}</h3><div class="g2">${fNum('Spalten', 'cols', f.cols || 1, { min: 1, max: 20 })}${fNum('Abstand', 'gut', f.gut ?? 12, { t: 'len', min: 0 })}</div>${f.area ? '' : `<p class="note">${f.h ? 'Feste Höhe.' : 'Höhe richtet sich nach dem Text.'}</p>`}${q.over ? '<p class="note warn">Der Text passt nicht ganz in den Rahmen.</p>' : ''}<div class="bt">${f.area ? '' : btn('An Text anpassen', 'fit')}${S().length > 1 ? btn('Verketten', 'link') : ''}${one ? '' : btn('Verkettung lösen', 'unlink')}</div></section>`; } return s;
}
/* Eingaben der Palette, die kein einfaches Feld sind */
function textInput(d, n, done) {
  if (d.act === 'tx') { txInput(d, n, done); return true; }
  if (d.act === 'tfp' || d.act === 'tfc') { if (done) useTst(d.act[2], n.value || null); return true; }
  if (d.act === 'wrap') { S().forEach(i => { if (n.checked) i.wo ??= 8.5; else delete i.wo; }); return true; } if (!/^tab[ptl]$/.test(d.act || '')) return false; if (!done) return true; const T = curTabs(), t = T[+d.i]; if (!t) return true; if (d.act === 'tabp') { const v = parseFloat(n.value.replace(',', '.')); if (v > 0) t.p = v * UNITS[doc.unit]; } if (d.act === 'tabt') t.t = n.value; if (d.act === 'tabl') { if (n.value) t.l = n.value; else delete t.l; } putTabs(T); return true;
}
