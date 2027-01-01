'use strict';
/* Mehrere Dokumente zugleich: Reiter, Wechseln, Schließen, Sichern, Kopieren und Importieren zwischen Dokumenten.
   doc, last, past, future, view und die Auswahl gehören immer zum aktiven Dokument TAB. Beim Wechsel legt stash() sie dort ab. */
let DOCS = [], TAB = null, booted = false, lsN = 0, flying = 0, opening = ''; const GONE = new Set(['cur']);
const isDirty = t => (t === TAB ? last : t.last) !== t.saved;
const usedAssets = s => { const a = {}; for (const k in assets) if (s.includes(k)) a[k] = assets[k]; return a; };
const mkTab = (d, js = JSON.stringify(d)) => ({ id: uid(), doc: d, last: js, saved: js, past: [], future: [], view: null, layer: Math.max(0, d.layers.length - 1), page: 0, sel: [], psel: [], cm: [], symEdit: null });
function stash() { if (TAB) Object.assign(TAB, { doc, last, past, future, view: sz.ok ? { ...view } : TAB.view, layer: ui.layer, page: ui.page, sel: [...ui.sel], psel: [...ui.psel], cm: [...CMEM], symEdit: ui.symEdit || null }); }
/* Angefangenes abschließen, bevor das Dokument den Platz räumt */
function settle() { endText(); T[ui.tool].leave?.(); if (D) { D = null; active = null; revert(); } }
function showDoc(t) { anStop(true); wetDry(); if (bmCv) bmHide();
  if (TAB === t) return; if (TAB) { settle(); stash(); }
  TAB = t; ({ doc, last, past, future } = t); ui.layer = clamp(t.layer, 0, doc.layers.length - 1); ui.page = clamp(t.page, 0, doc.pages.length - 1); ui.sel = t.sel.filter(id => find(id)); ui.psel.clear(); t.psel.forEach(k => ui.psel.add(k)); ui.symEdit = t.symEdit; ui.attr = ui.stop = 0; MIXC.clear(); SPX.clear(); SMIX.clear(); CMEM.clear(); for (const [h, c] of t.cm) CMEM.set(h, c); if (doc.icc && !prof()) loadProfile(doc.icc).then(() => { MIXC.clear(); if (TAB === t) refresh(); }, fail);
  T.pen.d = null; snapCache = null; guidesLive = []; nodes.clear(); gLay.innerHTML = ''; ANM.key = null; ANM.cam = false; ANM.snd = null; anRebase(); if (doc.anim && anAny()) ANM.open = true; restoreFonts(); view.rot = 0; view.mir = false; if (t.view) Object.assign(view, t.view); else if (sz.ok) fit(page()); refresh(); lsSoon(); $('#dtabs .on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); autosave(50);
}
/* Öffnet ein Dokument in einem neuen Reiter. Die unberührte Startzeichnung macht dabei Platz. */
function loadDoc(j) {
  Object.assign(assets, j.assets || {}); const t = mkTab(typeof j.doc === 'string' ? JSON.parse(j.doc) : j.doc), old = TAB, i = DOCS.indexOf(TAB);
  if (old?.fresh && !isDirty(old) && !past.length && !future.length) { DOCS.splice(i, 1, t); GONE.add('tab:' + old.id); } else DOCS.splice(i + 1, 0, t); t.file = opening; showDoc(t);
}
async function closeDoc(t = TAB) {
  if (isDirty(t)) { showDoc(t); const v = await form(`„${esc(doc.name)}“ schließen`, [['s', t.so ? 'Änderungen in das Smart-Objekt übernehmen' : 'Vorher als Datei speichern. Ohne Speichern gehen die Änderungen verloren.', 'check', true]], 'Schließen'); if (!v || v.s && !await cmd.save()) return; }
  const i = DOCS.indexOf(t); if (i < 0) return; DOCS.splice(i, 1); GONE.add('tab:' + t.id); try { if (JSON.parse(localStorage.getItem('freihand'))?.id === t.id) localStorage.removeItem('freihand'); } catch { }
  if (t === TAB) { settle(); TAB = null; if (DOCS.length) showDoc(DOCS.find(q => q.id === t.so?.home) || DOCS[Math.min(i, DOCS.length - 1)]); else { loadDoc({ doc: newDoc() }); TAB.fresh = true; } } refresh(); autosave();
}
const stepDoc = d => showDoc(DOCS[(DOCS.indexOf(TAB) + d + DOCS.length) % DOCS.length]);
const freeName = n => { const S = new Set(DOCS.map(t => t.doc.name)); if (!S.has(n)) return n; let i = 2; while (S.has(n + ' ' + i)) i++; return n + ' ' + i; };
/* Gleichnamige Dokumente unterscheidet der Dateiname im Reiter */
const tabName = t => t.file && DOCS.some(q => q !== t && q.doc.name === t.doc.name) ? t.file : t.doc.name;
const opened = () => `„${doc.name}“ geöffnet`;

/* ---------- Reiter ---------- */
const dtabs = $('#dtabs'); let dtabsH = '';
function drawTabs() {
  if (TAB) TAB.doc = doc; const h = DOCS.map((t, i) => { const n = esc(tabName(t)), d = isDirty(t); return `<div class="dt${t === TAB ? ' on' : ''}" data-i="${i}"><button role="tab" aria-selected="${t === TAB}" data-roh title="${n}${d ? spT(' (nicht als Datei gespeichert)') : ''}">${n}${d ? ' *' : ''}</button><button class="x" aria-label="${n} schließen" title="Schließen">×</button></div>`; }).join('') + '<button class="plus" aria-label="Neues Dokument" title="Neues Dokument">+</button>'; if (h !== dtabsH) dtabs.innerHTML = dtabsH = h;
}
dtabs.onclick = e => { const b = e.target.closest('button'), i = b?.closest('.dt')?.dataset.i; if (!b) return; if (b.className === 'plus') return cmd.newDoc(); if (b.className === 'x') return closeDoc(DOCS[i]); showDoc(DOCS[i]); };
dtabs.ondblclick = e => { if (e.target.closest('.dt.on [role=tab]')) cmd.docProps(); };
dtabs.onauxclick = e => { const i = e.target.closest('.dt')?.dataset.i; if (e.button === 1 && i) { e.preventDefault(); closeDoc(DOCS[i]); } };
/* Dateien auf der Zeichenfläche werden importiert, überall sonst geöffnet */
addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
addEventListener('drop', e => { if (e.defaultPrevented || !e.dataTransfer.files.length) return; e.preventDefault(); importFiles([...e.dataTransfer.files], null, true); });

/* ---------- Automatisch sichern: jedes Dokument hat einen eigenen Eintrag ---------- */
const idb = () => new Promise((r, j) => { const q = indexedDB.open('freihand', 1); q.onupgradeneeded = () => q.result.createObjectStore('d'); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); });
async function idbPut(puts, dels) { const d = await idb(); try { await new Promise((r, j) => { const t = d.transaction('d', 'readwrite'), s = t.objectStore('d'); for (const [k, v] of puts) s.put(v, k); for (const k of dels) s.delete(k); t.oncomplete = r; t.onerror = t.onabort = () => j(t.error); }); } finally { d.close(); } }
async function idbAll() { const d = await idb(); try { return await new Promise((r, j) => { const s = d.transaction('d').objectStore('d'), a = s.getAllKeys(), b = s.getAll(); b.onsuccess = () => r(new Map(a.result.map((k, i) => [k, b.result[i]]))); a.onerror = b.onerror = () => j(new Error('Lesen fehlgeschlagen')); }); } finally { d.close(); } }
function autosave(ms = 600) { clearTimeout(saveT); saveT = setTimeout(flush, ms); }
const tabRec = t => ({ id: t.id, t: Date.now(), doc: t.last, dirty: isDirty(t), fresh: !!t.fresh, file: t.file, so: t.so, assets: usedAssets(t.last) });
async function flush() {
  clearTimeout(saveT); saveT = 0; if (!booted || !TAB) return; stash(); const todo = DOCS.filter(t => t.wr !== t.last || t.wd !== isDirty(t)).map(t => ({ t, js: t.last, d: isDirty(t) })), del = [...GONE], n = lsN; flying++;
  try { await idbPut([...todo.map(q => ['tab:' + q.t.id, tabRec(q.t)]), ['tabs', { t: Date.now(), order: DOCS.map(t => t.id), cur: TAB.id }]], del); for (const q of todo) { q.t.wr = q.js; q.t.wd = q.d; } del.forEach(k => GONE.delete(k)); if (n === lsN) try { localStorage.removeItem('freihand'); } catch { } $('#saved').textContent = 'Automatisch gesichert'; } catch (e) { console.warn(e); $('#saved').textContent = 'Nicht gesichert: Browserspeicher gesperrt'; } finally { flying--; }
}
/* Beim Schließen sofort sichern: IndexedDB ist dafür zu langsam */
const flushNow = () => { if (!saveT && !flying || !TAB) return; stash(); lsN++; try { localStorage.setItem('freihand', JSON.stringify(tabRec(TAB))); } catch { } flush(); };
addEventListener('pagehide', flushNow); document.addEventListener('visibilitychange', () => document.hidden && flushNow());
/* Beim Start: alle offenen Dokumente holen, auch den einzelnen Eintrag „cur“ älterer Fassungen */
async function bootDocs() {
  let M = new Map(), q = null; try { M = await idbAll(); } catch { } try { q = JSON.parse(localStorage.getItem('freihand')); } catch { }
  const meta = M.get('tabs') || { order: [] }, recs = new Map(); for (const [k, v] of M) if (k.startsWith('tab:')) recs.set(k.slice(4), v); const pos = id => { const i = meta.order.indexOf(id); return i < 0 ? 1e9 : i; }; let L = [...recs.keys()].sort((a, b) => pos(a) - pos(b)).map(id => recs.get(id)), cur = meta.cur;
  const old = M.get('cur'); if (old?.doc) L.push({ ...old, id: uid(), dirty: true, old: 1 });
  if (q?.doc) { if (q.id && q.t > (meta.t || 0)) cur = q.id; const i = L.findIndex(r => q.id ? r.id === q.id : r.old); if (i < 0) L.push({ dirty: true, ...q, id: q.id || uid() }); else if (q.t > (L[i].t || 0)) L[i] = { ...L[i], ...q, id: L[i].id }; }
  for (const r of L) try { const d = typeof r.doc === 'string' ? JSON.parse(r.doc) : r.doc; if (!d.layers?.length) continue; Object.assign(assets, r.assets || {}); const t = mkTab(d); t.id = r.id; t.fresh = !!r.fresh; t.file = r.file; if (r.so) t.so = r.so; if (r.dirty) t.saved = null; if (recs.get(r.id) === r) { t.wr = t.last; t.wd = !!r.dirty; } DOCS.push(t); } catch (e) { console.error(e); }
  if (DOCS.length) showDoc(DOCS.find(t => t.id === cur) || DOCS[DOCS.length - 1]); else { starter(); TAB.fresh = true; } booted = true; refresh(); if (saveT) autosave();
}

/* ---------- Objekte in ein anderes Dokument übernehmen ---------- */
const symRefs = o => [...JSON.stringify(o).matchAll(/"sym":"([^"]+)"/g)].map(m => m[1]), noIds = o => JSON.stringify(o, (k, v) => k === 'id' ? undefined : v);
/* Kopie mit neuen Kennungen. Verbinder zeigen danach auf die mitkopierten Objekte. */
function dupAll(items) { const c = detachCopy(clone(items)), m = new Map(); /* Eine Kopie behält die benannten Bewegungen für Spiele */ if (doc.spiel?.clips?.length) for (const it of c) if (it.an) it.ac = it.ac && !doc.spiel.clips.some(q => q.f === it.id) ? it.ac : it.id; for (const { it } of walk(c)) { const o = it.id; it.id = uid(); m.set(o, it.id); } for (const { it } of walk(c)) if (it.type === 'conn') { it.a = m.get(it.a) || it.a; it.b = m.get(it.b) || it.b; } else if (it.type === 'text') { if (it.chain) { it.chain = it.chain.map(id => m.get(id)).filter(Boolean); if (!it.chain.length) delete it.chain; } if (it.link) { it.link = m.get(it.link); if (!it.link) delete it.link; } } return c; }
/* Alles, was die Objekte aus ihrem Dokument brauchen: Symbole, Stile, feste CMYK-Werte */
function srcOf(items, d, id) {
  const st = new Set(); for (const { it } of walk(items)) if (it.st) st.add(it.st); const styles = (d.styles || []).filter(s => st.has(s.id)), need = new Set(), add = o => { for (const k of symRefs(o)) if (!need.has(k)) { need.add(k); const s = (d.symbols || []).find(q => q.id === k); if (s) add(s.items); } }; add(items); add(styles);
  return clone({ id, styles, tst: usedTst([items, [...need].map(k => (d.symbols || []).find(q => q.id === k)?.items)], d), symbols: (d.symbols || []).filter(s => need.has(s.id)), cmyk: d.cmyk || {}, spots: d.spots || {}, inks: d.inks || [] });
}
/* Bringt Objekte samt Zubehör ins aktive Dokument und liefert die Kopien. Gleiches wird nicht doppelt angelegt, und was im
   Zieldokument unter derselben Kennung oder demselben Farbwert schon anders vorhanden ist, bleibt dort unverändert. */
function adopt(items, src) {
  const same = src.id === TAB.id; if (src.tst) items = adoptTst(items, src.tst); let o = clone({ items, symbols: src.symbols, styles: src.styles });
  if (!same) { let s = JSON.stringify(o); const map = {}; for (const h of new Set((s.match(/"#[0-9a-f]{6}"/gi) || []).map(q => q.slice(1, -1).toLowerCase()))) { const c = src.cmyk[h], sp = src.spots?.[h]; if (sp) { for (const k in sp.s) if (!inkDef(k)) { (doc.inks ||= []).push(clone(src.inks.find(q => q.n === k) || { n: k, c: [0, 0, 0, 100], h: '#000000' })); doc.swatches.push({ name: k, c: regInk({ s: { [k]: 1 } }, null, true) }); } const n = regInk(sp, h, true); if (n !== h) map[h] = n; continue; } if (!c && !doc.cmyk?.[h] && !doc.spots?.[h]) continue; const n = regCmyk(c || rgb2cmyk(hex2rgb(h)), h); if (n !== h) map[h] = n; } if (Object.keys(map).length) s = s.replace(/"(#[0-9a-f]{6})"/gi, (a, h) => `"${map[h.toLowerCase()] || h}"`); o = JSON.parse(s); }
  const rs = {}, rt = {}, seen = new Set(), ren = q => Object.keys(rs).length ? JSON.parse(JSON.stringify(q).replace(/"sym":"([^"]+)"/g, (a, k) => `"sym":"${rs[k] || k}"`)) : q;
  const take = (list, x, key, R) => { const js = noIds(x[key]) + noIds(x.fx || 0), eq = q => noIds(q[key]) + noIds(q.fx || 0) === js, ex = list.find(q => q.id === x.id); if (ex && (same || eq(ex))) return; const tw = !same && list.find(eq); if (tw) { R[x.id] = tw.id; return; } const id = ex ? uid() : x.id; if (id !== x.id) R[x.id] = id; list.push({ ...x, id }); };
  const put = id => { if (seen.has(id)) return; seen.add(id); const s = o.symbols.find(q => q.id === id); if (!s) return; symRefs(s.items).forEach(put); s.items = ren(s.items); take(doc.symbols ||= [], s, 'items', rs); }; o.symbols.forEach(s => put(s.id));
  for (const s of ren(o.styles)) take(doc.styles ||= [], s, 'attrs', rt); let c = dupAll(ren(o.items)); for (const { it } of walk(c)) { if (rt[it.st]) it.st = rt[it.st]; }
  if (!same) { const ids = new Set([...walk(c)].map(r => r.it.id)), ok = L => L.filter(i => { if (i.type === 'conn' && !(ids.has(i.a) && ids.has(i.b))) return false; if (i.items) i.items = ok(i.items); return true; }); c = ok(c); }
  for (const { it } of walk([...c, ...doc.symbols.flatMap(s => s.items)])) if (it.type === 'text') for (const [fn, fs] of fontsOf(it)) { const u = `font:${fn}:${fs}`; if (assets[u] && !(doc.fonts ||= []).includes(u)) doc.fonts.push(u); }
  return c;
}
const viewBox = () => ({ x: view.x, y: view.y, w: sz.w / view.z, h: sz.h / view.z });
const comeBack = into => { if (into.home !== TAB && DOCS.includes(into.home)) showDoc(into.home); };

/* Importieren: ein ganzes Dokument als eine Gruppe in Originalgröße ins offene Dokument setzen. Liefert Hinweise, bei Abbruch null. */
async function placeDoc(d, A, into, name) {
  Object.assign(assets, A || {}); restoreFonts(d.fonts); let L = d.layers.filter(l => l.vis && l.items.length).map(l => ({ name: l.name, items: l.items })); const hidden = d.layers.some(l => !l.vis && l.items.length), N = [];
  if (d.pages.length > 1) {
    const v = await ladeFrage(() => form('Seite importieren', [['p', `„${esc(name)}“ hat ${d.pages.length} Seiten`, { ...Object.fromEntries(d.pages.map((p, i) => ['s' + i, 'Seite ' + (i + 1)])), all: 'Alle Seiten nebeneinander' }, 's0']], 'Importieren')); if (!v) return null;
    if (v.p !== 'all') { const p = d.pages[v.p.slice(1)], keep = doc; doc = d; try { L = L.map(l => ({ ...l, items: l.items.filter(i => { const b = bounds(i); return b && b.x + b.w / 2 >= p.x && b.x + b.w / 2 <= p.x + p.w && b.y + b.h / 2 >= p.y && b.y + b.h / 2 <= p.y + p.h; }) })).filter(l => l.items.length); } finally { doc = keep; } }
  }
  if (hidden) N.push('Ausgeblendete Ebenen der Datei wurden nicht importiert.'); if (!L.length) return N;
  await Promise.all(L.flatMap(l => [...walk(l.items)]).filter(r => r.it.type === 'text').map(r => loadFonts(r.it).catch(() => { }))); comeBack(into);
  const all = L.flatMap(l => l.items), G = L.length > 1 ? L.map(l => mk('group', { items: l.items, name: l.name }, [])) : L[0].items, one = G.length === 1 ? G : [mk('group', { items: G, name }, [])], special = i => i.adjl || i.bm && i.bm !== 'normal' || i.type === 'group' && !i.iso && i.items.some(special);
  /* Einstellungsebenen und Mischmodi der Datei sollen nur auf die Datei selbst wirken */ if (one[0].type === 'group' && one[0].items.some(special)) one[0].iso = 1;
  const [it] = adopt(one, srcOf(all, d, null)); if (!it) return N;
  addItem(it); const b = bounds(it), p = page(), c = into.at || { x: p.x + p.w / 2, y: p.y + p.h / 2 }; if (b) { xf(it, mT(c.x - b.x - b.w / 2, c.y - b.y - b.h / 2)); const q = bounds(it), v = viewBox(); if (q.x < v.x || q.y < v.y || q.x + q.w > v.x + v.w || q.y + q.h > v.y + v.h) fit(uni(p, q)); if (q.w > p.w + 1 || q.h > p.h + 1) N.push('Die Zeichnung ist größer als die Seite. Sie wurde in Originalgröße eingesetzt und lässt sich mit dem Zeiger verkleinern.'); }
  if (ui.tool !== 'pointer') setTool('pointer'); ui.sel = [it.id]; commit(); return N;
}
/* SVG und Bilder öffnen: das Blatt bekommt die Größe der Datei */
function docFrom(it, w, h, name) { const d = newDoc(Math.max(10, w), Math.max(10, h), 1, 'mm', name); d.layers[0].items = it.type === 'group' && !it.clip && (it.op ?? 1) === 1 && !it.fx?.length ? it.items : [it]; loadDoc({ doc: d }); toast(opened()); }
function openSvg(text, name) {
  const it = importSvg(text), s = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement, vb = (s.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number), len = a => { const m = /^([\d.]+)\s*(px|pt|mm|cm|in)?$/.exec(s.getAttribute(a) || ''); return m ? m[1] * UNITS[m[2] || 'px'] : 0; }, W = len('width'), H = len('height'); let w = W, h = H; if (vb.length === 4 && vb[2] > 0) { const k = W ? W / vb[2] : .75; w = vb[2] * k; h = vb[3] * k; }
  if (!(w > 0 && h > 0)) { const b = bounds(it); xf(it, mT(-b.x, -b.y)); w = b.w; h = b.h; } docFrom(it, w, h, name);
}
