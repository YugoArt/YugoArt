'use strict';
/* Smart-Objekte wie in Photoshop: Der Inhalt liegt als Eintrag mit so: 1 in doc.symbols, in der Zeichnung stehen nur Verweise (type 'sym').
   Skalieren, Drehen, Masken und Filter liegen am Verweis, das Original bleibt unberührt. „Öffnen“ zeigt den Inhalt in einem eigenen Reiter,
   der sich in t.so = { home, sym } merkt, wohin er gehört. */
const soOf = it => { const s = it?.type === 'sym' && sym(it.sym); return s && s.so ? s : null; };
const soSel = () => { const it = S().find(soOf); if (!it) toast('Bitte zuerst ein Smart-Objekt auswählen'); return it; };
const soUses = (s, d = doc) => JSON.stringify(d.layers).split(`"sym":"${s.id}"`).length - 1;
const soKeep = (it, m) => { const q = {}; for (const k of ['op', 'bm', 'bu']) if (it[k] !== undefined) q[k] = clone(it[k]); return { ...q, m }; };
function soMake(name) {
  const s = need(1); if (!s) return null; if (s.length === 1 && soOf(s[0])) { toast('Das ist schon ein Smart-Objekt'); return null; } detachLive(s, true); const o = ordered(), b = boundsAll(o), id = uid(), one = o.length === 1 ? o[0] : null, c = dupAll(o).map(i => xf(i, mT(-b.x, -b.y))); let x = {};
  if (one) { x = soKeep(one, mT(b.x, b.y)); c[0].op = 1; c[0].bm = 'normal'; delete c[0].bu; } doc.symbols.push({ id, name: name || one?.name || spT('Smart-Objekt') + ' ' + (doc.symbols.filter(q => q.so).length + 1), items: c, so: 1 }); const it = mk('sym', { sym: id, m: mT(b.x, b.y) }, [], x); replaceWith(o, [it]); return it;
}
/* Texte aus .psd-Dateien, deren Schrift fehlt, zeigt das Smart-Objekt als Bild (it.tx = der Text dazu). Zum Bearbeiten kommt der Text an seine Stelle */
function soText(d) {
  const out = []; for (const l of d.layers) for (const { it } of [...walk(l.items)]) if (it.tx) { const { it: t, m } = it.tx, k = {}; for (const q of ['id', 'name', 'op', 'bm', ...EBK, 'fx', 'mask', 'hide', 'lock', 'lsb', 'lsm']) if (it[q] !== undefined) k[q] = it[q]; const n = xf(clone(t), mul(it.m, inv(m))); for (const q of Object.keys(it)) delete it[q]; Object.assign(it, n, k); if (n.fhfont) out.push(n.fhfont); } return [...new Set(out)];
}
/* Inhalt als eigenständiges Dokument */
function soDoc(s) {
  const b = soBox(s.items) || { x: 0, y: 0, w: 200, h: 200 }, src = srcOf(s.items, doc, TAB.id), d = newDoc(Math.max(10, b.w), Math.max(10, b.h), 1, doc.unit, s.name); d.pages[0].x = b.x; d.pages[0].y = b.y; const it = clone(s.items), n = (s.ly || []).reduce((q, l) => q + l.n, 0);
  if (n && n === it.length) { let k = 0; d.layers = s.ly.map(({ n: z, ...l }) => { const L = it.slice(k, k += z); if (!l.vis) L.forEach(i => delete i.hide); return { ...clone(l), items: L }; }); } else d.layers[0].items = it; const tx = soText(d);
  const have = new Set(src.symbols.map(q => q.id)); d.symbols = [...src.symbols, ...d.symbols.filter(q => !have.has(q.id))]; d.styles = src.styles; if (doc.tstyles) d.tstyles = clone(doc.tstyles); d.cmyk = src.cmyk; d.spots = src.spots; d.inks = src.inks; if (doc.icc) d.icc = doc.icc; if (doc.fonts) d.fonts = [...doc.fonts]; d.swatches = clone(doc.swatches); if (tx.length) d.sotx = tx; return d;
}
function soOpen(id) {
  const s = sym(id); if (!s) return; const home = TAB, t = DOCS.find(q => q.so && q.so.sym === id && q.so.home === home.id); if (t && (isDirty(t) || t.sk === JSON.stringify(s.items))) return showDoc(t); if (t) { DOCS.splice(DOCS.indexOf(t), 1); GONE.add('tab:' + t.id); } home.fresh = false; const D = soDoc(s), miss = D.sotx; delete D.sotx; loadDoc({ doc: D }); TAB.so = { home: home.id, sym: id }; TAB.sk = JSON.stringify(s.items); ui.tool !== 'pointer' && setTool('pointer'); refresh(); autosave(50); toast(miss ? `Die Schrift „${miss.join('“, „')}“ fehlt hier, der Text steht in einer ähnlichen. Über „Text › Eigene Schrift laden“ lässt sie sich ergänzen.` : 'Inhalt geöffnet. „Übernehmen“ oder Strg S aktualisiert das Original-Dokument.');
}
/* Geänderten Inhalt ins Ausgangsdokument zurückschreiben */
function soApply(back) {
  const t = TAB, h = DOCS.find(q => q.id === t.so?.home); if (!h) { delete t.so; refresh(); toast('Das Ausgangsdokument ist nicht mehr offen. Der Inhalt ist jetzt ein eigenes Dokument und lässt sich als Datei speichern.'); return false; }
  settle(); if (ser() !== last) commit(); const ly = doc.layers.map(({ items, ...l }) => ({ ...clone(l), n: items.length })), items = doc.layers.flatMap(l => l.items.map(i => l.vis ? clone(i) : { ...clone(i), hide: true })), src = srcOf(items, doc, t.id), fonts = doc.fonts || [], id = t.so.sym; if (!items.length) { toast('Der Inhalt ist leer und wurde nicht übernommen'); return false; }
  showDoc(h); const s = sym(id); if (!s) { showDoc(t); delete t.so; refresh(); toast('Das Smart-Objekt gibt es im Ausgangsdokument nicht mehr'); return false; } for (const u of fonts) if (!(doc.fonts ||= []).includes(u)) doc.fonts.push(u);
  const n = adopt(items, src), q = sym(id); q.items = n; if (n.length === items.length) q.ly = ly; else delete q.ly; commit(); t.saved = t.last; t.sk = JSON.stringify(q.items); const k = soUses(q); toast(`„${q.name}“ aktualisiert${k > 1 ? `, ${k} Kopien` : ''}`); if (!back) showDoc(t); else drawTabs(); return true;
}
/* Datei holen, über den normalen Import einlesen und das Ergebnis liefern. Der Zwischenschritt verschwindet aus dem Verlauf. */
const soIn = document.createElement('input'); soIn.type = 'file'; soIn.hidden = true; document.body.append(soIn);
function soPick(fn) { soIn.accept = $('#file').accept; soIn.value = ''; soIn.onchange = () => { const f = soIn.files[0]; if (f) void soFrom(f, fn).catch(fail); }; soIn.click(); }
async function soFrom(f, fn) { const t = TAB, n = past.length, l0 = last; await importFiles([f]); if (TAB !== t || last === l0 || !S().length) return; const k = past.length; await fn(f.name.replace(/(\.(freihand|yugoart))?\.\w+$/i, '')); if (past.length > k && past[k - 1] === l0 && n < k) { past.splice(k, 1); } refresh(); }
/* Neuen Inhalt in den Rahmen des alten einpassen */
const soBox = L => boundsAll(L.filter(i => !i.hide)) || boundsAll(L);
function soPut(s, items, name) { const a = soBox(s.items), b = boundsAll(items), k = Math.min(a.w / b.w, a.h / b.h) || 1; s.items = dupAll(items).map(i => xf(i, mul(mT(a.x + a.w / 2 - (b.x + b.w / 2) * k, a.y + a.h / 2 - (b.y + b.h / 2) * k), mS(k, k)), k)); delete s.ly; if (name) s.name = name; }
const SOCMD = {
  make() { if (soMake()) { ui.tabA = 'obj'; refresh(); toast('Smart-Objekt angelegt. Doppelklick öffnet das Original.'); } },
  open() { const it = soSel(); if (it) soOpen(it.sym); }, place() { soPick(n => { soMake(n); }); },
  replace(id) { const s = id ? sym(id) : soOf(soSel()); if (!s) return; const keep = [...ui.sel]; soPick(n => { const o = ordered(); soPut(s, o, n); removeIds(o.map(i => i.id)); ui.sel = keep.filter(q => find(q)); commit(); const k = soUses(s); toast(`Inhalt ersetzt${k > 1 ? `, in allen ${k} Kopien` : ''}. Lage, Maske und Filter sind geblieben.`); }); },
  swap() { const it = soSel(); if (!it) return; const o = ordered().filter(i => i !== it), s = soOf(it); if (!o.length) return toast('Bitte zum Smart-Objekt auch das Objekt auswählen, das hinein soll'); if (JSON.stringify(o).includes(`"sym":"${s.id}"`)) return toast('Ein Smart-Objekt kann sich nicht selbst enthalten'); detachLive(o, true); soPut(s, o); removeIds(o.map(i => i.id)); ui.sel = [it.id]; commit(); toast('Inhalt ersetzt'); },
  fork() { const it = soSel(); if (!it) return; const s = soOf(it), id = uid(); doc.symbols.push({ ...clone(s), id, name: s.name + ' Kopie' }); const q = dupAll([it])[0], f = find(it.id); q.sym = id; xf(q, mT(12, 12)); f.items.splice(f.items.indexOf(f.it) + 1, 0, q); ui.sel = [q.id]; commit(); toast('Eigenständige Kopie. Änderungen am Inhalt gelten nur hier.'); },
  reset() { const it = soSel(); if (!it) return; const b = bounds(it), n = soBox(soOf(it).items), m = mT(b.x + b.w / 2 - n.x - n.w / 2, b.y + b.h / 2 - n.y - n.h / 2), d = mul(m, inv(it.m)); if (it.mask && it.mask.lk !== false) it.mask.m = mul(d, it.mask.m); it.m = m; commit(); },
  async save() { const it = soSel(); if (!it) return; const s = soOf(it), d = soDoc(s), js = (delete d.sotx, JSON.stringify(d)); await saveBlob(fname(s.name) + ANG.datei, new Blob([JSON.stringify({ app: 'freihand', doc: d, assets: usedAssets(js) })], { type: 'application/json' })); },
  back() { if (soSel()) cmd.ungroup(); }
};
const SMARTMENU = [['In Smart-Objekt umwandeln', '', () => SOCMD.make()], ['Datei als Smart-Objekt einsetzen …', '', () => SOCMD.place()], '-', ['Inhalt öffnen und bearbeiten', 'Doppelklick', () => SOCMD.open()], ['Inhalt durch eine Datei ersetzen …', '', () => SOCMD.replace()], ['Inhalt durch die übrige Auswahl ersetzen', '', () => SOCMD.swap()], '-', ['Eigenständige Kopie', '', () => SOCMD.fork()], ['Originalgröße wiederherstellen', '', () => SOCMD.reset()], ['Inhalt als Datei sichern …', '', () => void SOCMD.save().catch(fail)], ['In normale Objekte zurückwandeln', '', () => SOCMD.back()]];
/* Angaben und Knöpfe in der Palette Objekt */
function soPanel(it) {
  const s = soOf(it); if (!s) return ''; const im = s.items.length === 1 && s.items[0].type === 'image' ? BM.get(s.items[0].asset)?.c : null, k = soUses(s), z = Math.round(mScale(it.m) * 100); if (s.items.length === 1) bmWarm(s.items[0].type === 'image' ? s.items[0] : null);
  return `<p class="note">${im ? `Original: ${im.width} × ${im.height} Pixel. ` : ''}Größe ${z} % vom Original${k > 1 ? `, ${k} Kopien` : ''}.</p><div class="bt">${btn('Inhalt öffnen', 'so:open', 'Original in einem eigenen Reiter bearbeiten', 'pri')}${btn('Ersetzen …', 'so:replace', 'Anderen Inhalt einsetzen, Lage und Filter bleiben')}${btn('Originalgröße', 'so:reset')}${btn('Zurückwandeln', 'so:back', 'Wieder normale Objekte daraus machen')}</div>`;
}
/* Leiste über der Zeichenfläche, solange der Inhalt eines Smart-Objekts offen ist */
const soBar = document.createElement('div'); soBar.id = 'sobar'; soBar.hidden = true; stage.append(soBar); soBar.addEventListener('pointerdown', e => e.stopPropagation());
soBar.addEventListener('click', e => { const k = e.target.dataset?.k; if (k === 'ok') soApply(true); if (k === 'no') { const h = DOCS.find(q => q.id === TAB.so?.home); if (h) showDoc(h); } });
function soRefresh() { const on = !!TAB?.so; soBar.hidden = !on; if (!on) return; const h = DOCS.find(q => q.id === TAB.so.home), t = `<span>Inhalt von „${esc(doc.name)}“</span><button data-k="ok" class="pri">Übernehmen und zurück</button><button data-k="no">Nur zurück</button>`; if (soBar._h !== t) soBar.innerHTML = soBar._h = t; soBar.lastChild.hidden = !h; }
/* Beim Speichern in eine Datei: Smart-Inhalte ohne Verwendung weglassen */
function soPrune(d) { for (;;) { const s = JSON.stringify(d), n = d.symbols.length; d.symbols = d.symbols.filter(q => !q.so || s.includes(`"sym":"${q.id}"`)); if (d.symbols.length === n) return d; } }
const SOACT = { so: k => { if (SOCMD[k]) mkRun(() => SOCMD[k]())(); return 1; }, soopen: id => { if (sym(id)) soOpen(id); return 1; }, sorep: id => { if (sym(id)) SOCMD.replace(id); return 1; } };
