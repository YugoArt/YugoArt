'use strict';
/* Recraft für Bilder: aus Text, nach einer Vorlage, im eigenen Stil, mit festen Farben. Dazu Stelle ändern, Gegenstand und Hintergrund entfernen, erweitern, vergrößern.
   Alles kostet Guthaben beim Benutzer selbst. Darum steht der Preis vor jedem Auftrag da, und jeder Auftrag geht genau einmal hinaus.
   Einheiten je Auftrag, 1000 Einheiten = 1 Dollar (Preisliste vom 01.01.2027) */
const RBM = { recraftv4_1_flash_v2: ['Schnell, 0,7 Cent', 7], recraftv4_1: ['Normal, 3,5 Cent', 35], recraftv4_1_utility: ['Schlicht, für Gebrauchsgrafik, 3,5 Cent', 35], recraftv4_1_pro: ['Pro, doppelte Auflösung, 21 Cent', 210], recraftv4_1_utility_pro: ['Schlicht Pro, doppelte Auflösung, 21 Cent', 210] };
const RBV = { recraftv4_1: ['Normal, 4 Cent', 40], recraftv4_1_utility: ['Schlicht, für Gebrauchsgrafik, 4 Cent', 40] };
const RBS = { recraftv4_styles: ['Bilder, 3,5 Cent je Bild', 35], recraftv4_styles_pro: ['Bilder mit doppelter Auflösung, 10 Cent je Bild', 100], recraftv4_styles_vector: ['Vektorzeichnungen, 5 Cent je Zeichnung', 50], recraftv4_styles_pro_vector: ['Feine Vektorzeichnungen, 12 Cent je Zeichnung', 120] };
const RBHG = { hier: 'Auf diesem Gerät, kostenlos', rc: 'Recraft, 1 Cent' }, RBED = { weg: 2, neu: 40, um: 40, alles: 40, hg: 40 }, RBSTKEY = 'freihand-ki-stile', RBSTPREIS = 5;
Object.assign(KI, { rm: 'recraftv4_1', rv: '', rst: 50, rcf: [], rcg0: '', hgw: 'weg', hgd: 'hier', stn: false, stb: [], stname: '', stm: 'recraftv4_styles', stx: 'flexible', stw: false, stl: [] });
try { const L = JSON.parse(localStorage.getItem(RBSTKEY) || '[]'); if (Array.isArray(L)) KI.stl = L.filter(s => s && typeof s.id === 'string' && /^[\w-]{1,80}$/.test(s.id) && RBS[s.m]).map(s => ({ id: s.id, m: s.m, n: String(s.n || 'Stil').slice(0, 40) })).slice(0, 50); } catch { }
const rbStilKeep = () => { try { localStorage.setItem(RBSTKEY, JSON.stringify(KI.stl)); } catch { } };
const rbStil = k => { const s = String(k).startsWith('st:') && KI.stl.find(q => 'st:' + q.id === k); return s ? { ...s, p: RBS[s.m][1] } : null; };
const rbStile = vek => Object.fromEntries(KI.stl.filter(s => s.m.endsWith('_vector') === vek).map(s => ['st:' + s.id, `Mein Stil „${esc(s.n)}“, ${rcGeld(RBS[s.m][1])}`]));

/* ---------- Was ist gewählt, was kostet es? ---------- */
const rbHgWeg = () => KI.em === 'hg' && KI.hgw === 'weg';
function rbModelle() { const L = KI.rv === 'vorl' ? RBV : { ...RBM, ...rbStile(false) }; if (!Object.hasOwn(L, KI.rm)) KI.rm = 'recraftv4_1'; return L; }
const rbPreis = () => { const L = rbModelle(); return rbStil(KI.rm)?.p ?? L[KI.rm][1]; }, rbEdPreis = () => rbHgWeg() ? 10 : RBED[KI.em];
/* Knopf sperren, solange Schlüssel oder Guthaben fehlen */
function rbZu() { const p = KI.tab === 'bild' && KI.bq === 'rc' ? rbPreis() : KI.tab === 'edit' && kiEng() === 'rc' ? rbEdPreis() : null; return p !== null && (!KI.keys.rc || KI.rcg !== null && KI.rcg < p); }
const rbNeed = B => KI.keys.rc ? '' : `<p class="kin">Recraft kostet Geld. Dafür brauchst du dort ein eigenes Konto mit Guthaben. ${B('tab:key', 'Schlüssel eintragen')}</p>`;
const rbGeld = p => !KI.keys.rc ? '' : `<p class="kin" id="rc_geld">Dieser Auftrag kostet <b>${rcGeld(p)}</b>.${KI.rcg === null ? '' : ` Dein Guthaben bei Recraft: ${rcGeld(KI.rcg)}.${KI.rcg < p ? ' Das reicht nicht.' : ''}`}</p>`;
function rbPruef(tab) {
  if (tab === 'bild' && KI.bq === 'rc' && KI.rv === 'vorl' && !KI.src || tab === 'vec' && KI.vq === 'vorl' && !KI.src) return new KiErr('Bitte zuerst eine Vorlage wählen.');
  if ((tab === 'bild' && KI.bq === 'rc' || tab === 'edit' && kiEng() === 'rc') && !KI.keys.rc) return new KiErr('Dafür brauchst du einen eigenen Schlüssel von Recraft mit Guthaben.', 1); return null;
}

/* ---------- Bilder hin und zurück ---------- */
/* auf erlaubte Maße bringen: kurze Seite mindestens min, lange höchstens max, auf weißem Grund */
function rbPass(c, max = 2048, min = 256) {
  const g = Math.max(c.width, c.height), s = Math.min(c.width, c.height), k = Math.max(Math.min(1, max / g), min / s), w = Math.max(min, Math.round(c.width * k)), h = Math.max(min, Math.round(c.height * k)); if (Math.max(w, h) > 4096) throw new KiErr('Die Vorlage ist zu schmal für Recraft. Bitte einen weniger länglichen Ausschnitt wählen.');
  const n = cvs(w, h, true); n.g.fillStyle = '#fff'; n.g.fillRect(0, 0, w, h); n.g.imageSmoothingQuality = 'high'; n.g.drawImage(c, 0, 0, w, h); return n;
}
async function rbUrl(c) { let f = await kiBlob(c, 'image/png'); if (f.size > 14e6) f = await kiBlob(c, 'image/jpeg', .95); return readAs(f, 'DataURL'); }
async function rbCvs(b64, max = 4096) { const B = unb64(b64), t = B[0] === 0x89 ? 'image/png' : B[0] === 0xff ? 'image/jpeg' : 'image/webp', u = URL.createObjectURL(new Blob([B], { type: t })); try { const im = new Image(); im.src = u; await im.decode(); const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = cvs(Math.round(im.naturalWidth * k), Math.round(im.naturalHeight * k), true); c.g.imageSmoothingQuality = 'high'; c.g.drawImage(im, 0, 0, c.width, c.height); return c; } catch { throw kiSay('', 'Recraft'); } finally { URL.revokeObjectURL(u); } }
async function rbRuf(pfad, body, preis, job, max) {
  if (!KI.keys.rc) throw new KiErr('Dafür brauchst du einen eigenen Schlüssel von Recraft mit Guthaben.', 1); const j = await rcCall('/images/' + pfad, { ...body, response_format: 'b64_json', image_format: 'png' }, job.sig), u = Number.isFinite(+j.credits) && j.credits !== null ? +j.credits : preis, im = j.image || j.data?.[0];
  if (KI.rcg !== null) KI.rcg = Math.max(0, KI.rcg - u); if (!im?.b64_json) throw kiSay('', 'Recraft'); job.say('Das Ergebnis wird geholt …'); return { c: await rbCvs(im.b64_json, max), cost: u };
}

/* ---------- Bild aus Text oder nach Vorlage ---------- */
const rbKraft = () => clamp(+KI.rst || 50, 5, 100) / 100, rbHex = h => ({ rgb: hex2rgb(h) });
const rbFarben = () => { const o = {}; if (KI.rcf.length) o.colors = KI.rcf.map(rbHex); if (KI.rcg0) o.background_color = rbHex(KI.rcg0); return Object.keys(o).length ? { controls: o } : {}; };
async function rbBild(job) {
  rbModelle(); const p = rbPreis(), st = rbStil(KI.rm), z = st ? '' : KIST[KI.st][1], prompt = KI.txt.trim().slice(0, 1200) + (z ? ', ' + z : ''); job.say('Recraft zeichnet …'); let r;
  if (KI.rv === 'vorl') r = await rbRuf('imageToImage', { image_url: await rbUrl(rbPass(KI.src.c)), prompt, strength: rbKraft(), model: KI.rm, n: 1, ...rbFarben() }, p, job);
  else { const [, a, b] = KIFO[KI.fo]; r = await rbRuf('generations', { prompt, model: st ? st.m : KI.rm, ...(st ? { style_id: st.id } : {}), size: `${a}:${b}`, n: 1, ...rbFarben() }, p, job); }
  return { c: r.c, url: r.c.toDataURL('image/png'), cost: r.cost };
}

/* ---------- Ändern ---------- */
/* C Bild, R Ausschnitt, a Markierung im Ausschnitt (null: ganzes Bild) */
async function rbStelle(C, R, a, em, txt, job) {
  const s0 = cvs(R.w, R.h, true); s0.g.fillStyle = '#fff'; s0.g.fillRect(0, 0, R.w, R.h); s0.g.drawImage(C, R.x, R.y, R.w, R.h, 0, 0, R.w, R.h); const s = rbPass(s0), body = { image_url: await rbUrl(s) };
  if (a) { const m = cvs(R.w, R.h, true), I = m.g.createImageData(R.w, R.h), d = I.data; for (let i = 0; i < a.length; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = a[i] > 40 ? 255 : 0; d[i * 4 + 3] = 255; } m.g.putImageData(I, 0, 0); const n = cvs(s.width, s.height, true); n.g.imageSmoothingEnabled = false; n.g.drawImage(m, 0, 0, n.width, n.height); body.mask_url = await readAs(await kiBlob(n, 'image/png'), 'DataURL'); }
  if (em !== 'weg') { body.prompt = txt; body.n = 1; } if (em === 'alles') { body.strength = rbKraft(); body.model = 'recraftv4_1'; }
  job.say('Recraft arbeitet am Bild …'); const r = await rbRuf({ weg: 'eraseRegion', neu: 'inpaint', um: 'inpaint', alles: 'imageToImage', hg: 'replaceBackground' }[em], body, RBED[em], job); if (KI.ed) KI.ed.by = `Von Recraft, gekostet hat es ${rcGeld(r.cost)}`; return r.c;
}
/* Hintergrund durchsichtig machen. Von Recraft zählt bei verkleinerten Vorlagen nur der Umriss, damit das Bild so scharf bleibt wie vorher */
async function rbGrundWeg(C, eng, job) {
  if (eng !== 'rc') { job.say('Das Motiv wird gesucht …'); await later(); const o = await kiCut(C); if (!o) throw new KiErr('Im Bild ist kein einzelnes Motiv zu erkennen.'); return o; }
  const s = rbPass(C, 4000); job.say('Recraft arbeitet am Bild …'); const r = await rbRuf('removeBackground', { image_url: await rbUrl(s) }, 10, job); if (KI.ed) KI.ed.by = `Von Recraft, gekostet hat es ${rcGeld(r.cost)}`; if (r.c.width === C.width && r.c.height === C.height && isOpaque(C)) return r.c;
  const o = cvs(C.width, C.height, true); o.g.drawImage(C, 0, 0); o.g.globalCompositeOperation = 'destination-in'; o.g.imageSmoothingQuality = 'high'; o.g.drawImage(r.c, 0, 0, o.width, o.height); return o;
}
/* Für „Bild erweitern“: liefert das Bild samt neuem Rand */
async function rbRand(c, l, r, o, u, t, job) {
  const W = c.width + l + r, H = c.height + o + u, k = Math.max(Math.min(1, 2048 / Math.max(W, H)), 256 / Math.min(c.width, c.height)), s = rbPass(c, Math.max(c.width, c.height) * k), z = v => Math.round(v * k); job.say('Recraft arbeitet am Bild …');
  const e = { expand_left: z(l), expand_right: z(r), expand_top: z(o), expand_bottom: z(u) }; for (const q in e) if (!e[q]) delete e[q]; return (await rbRuf('outpaint', { image_url: await rbUrl(s), prompt: t || 'Natural continuation of the scene', ...e, n: 1 }, 40, job)).c;
}
async function rbGross(c, neu, job) { const s = rbPass(c, 4000, neu ? 256 : 32); job.say('Recraft arbeitet am Bild …'); return (await rbRuf(neu ? 'creativeUpscale' : 'crispUpscale', { image_url: await rbUrl(s) }, neu ? 250 : 4, job, BMAX)).c; }

/* ---------- Eigener Stil ---------- */
async function rbStilNeu() {
  if (KI.stw) return; delete KI.err.stil; if (!KI.stb.length) { KI.err.stil = new KiErr('Bitte zuerst mindestens ein Bild dazunehmen.'); return kiDraw(); } KI.stw = true; kiDraw();
  try {
    const L = []; for (const q of KI.stb) { const f = await kiBlob(rbPass(q.c, 1536), 'image/jpeg', .93); L.push(await readAs(f, 'DataURL')); } const j = await rcCall('/styles', { model: KI.stm, match: KI.stx, image_urls: L }); if (!/^[\w-]{1,80}$/.test(String(j.id || ''))) throw kiSay('', 'Recraft'); if (KI.rcg !== null) KI.rcg = Math.max(0, KI.rcg - RBSTPREIS);
    const s = { id: j.id, m: KI.stm, n: KI.stname.trim().slice(0, 40) || `Stil ${KI.stl.length + 1}` }; KI.stl.push(s); rbStilKeep(); KI.stb = []; KI.stname = ''; KI.stn = false; if (s.m.endsWith('_vector')) { KI.vq = 'text'; KI.vm = 'st:' + s.id; KI.tab = 'vec'; } else { KI.rm = 'st:' + s.id; KI.rv = ''; KI.bq = 'rc'; KI.tab = 'bild'; } toast('Der Stil ist angelegt und gewählt');
  } catch (e) { console.warn(e); KI.err.stil = e instanceof KiErr ? e : new KiErr('Das hat nicht geklappt: ' + (e.message || e)); } finally { KI.stw = false; kiDraw(); }
}
function rbStilHtml(B, Se) {
  const e = KI.err.stil, zu = !KI.keys.rc || !KI.stb.length || KI.stw || KI.rcg !== null && KI.rcg < RBSTPREIS;
  return `<div class="kin" role="group" aria-label="Eigener Stil"><h3>Eigener Stil</h3><p class="note">Nimm ein bis zehn Bilder, die so aussehen, wie du es möchtest. Recraft merkt sich daraus Farben, Strich und Stimmung. Nimm nur Bilder, die du dafür verwenden darfst.</p><div class="rbs">${KI.stb.map((q, i) => `<span><img src="${q.url}" alt="">${B('rb:x-' + i, '×')}</span>`).join('')}</div><div class="bt">${B('rb:ssel', 'Auswahl dazunehmen', '', KI.stb.length > 9)}${B('rb:sfile', 'Bilddatei dazunehmen …', '', KI.stb.length > 9)}</div>
<label for="ki_stname">Name</label><input type="text" id="ki_stname" data-v="stname" maxlength="40" value="${esc(KI.stname)}">${Se('stm', 'Wofür?', RBS)}${Se('stx', 'Wie genau?', { flexible: 'Frei, der Stil ist eine Anregung', precise: 'Streng, möglichst nah an den Bildern' })}${e ? `<p class="warn" role="alert">${esc(e.message)}</p>` : ''}<div class="bt">${B('rb:szu', 'Abbrechen')}${B('rb:sneu', KI.stw ? 'Stil wird angelegt …' : `Stil anlegen für ${rcGeld(RBSTPREIS)}`, 'pri', zu)}</div>${KI.stl.length ? `<p class="note">Deine Stile. „Entfernen“ nimmt sie nur aus dieser Liste, bei Recraft bleiben sie.</p><ul>${KI.stl.map((s, i) => `<li><span data-roh>${esc(s.n)}</span> ${B('rb:weg-' + i, 'Entfernen')}</li>`).join('')}</ul>` : ''}</div>`;
}

/* ---------- Bedienung ---------- */
const rbKraftHtml = () => `<label class="kir rbk">Wie stark verändern?<input type="range" id="ki_rst" data-v="rst" min="5" max="100" step="5" value="${KI.rst}"><output>${KI.rst} %</output></label>`;
function rbFarbHtml(B) { return `<div class="rbf" role="group" aria-label="Feste Farben"><span>Feste Farben</span>${KI.rcf.map((c, i) => `<input type="color" data-rf="${i}" value="${c}" aria-label="Farbe ${i + 1}">`).join('')}${KI.rcf.length < 10 ? B('rb:fneu', '+ Farbe') : ''}${B('rb:fsel', 'Aus der Auswahl')}${KI.rcf.length ? B('rb:fweg', 'Keine') : ''}<label class="ck"><input type="checkbox" id="rb_hg"${KI.rcg0 ? ' checked' : ''}><span>Hintergrund</span></label>${KI.rcg0 ? `<input type="color" data-rf="hg" value="${KI.rcg0}" aria-label="Farbe des Hintergrunds">` : ''}</div>`; }
const rbWell = B => `<div class="kiw sm">${KI.src ? `<img src="${KI.src.url}" alt="Vorlage"><small>${esc(KI.src.n)}</small>` : '<p>Noch keine Vorlage</p>'}</div><div class="bt">${B('sel', 'Auswahl nehmen')}${B('file', 'Bilddatei wählen …')}</div>`;
function rbHtml({ B, Se, busy }) { const v = KI.rv === 'vorl', L = rbModelle(); return `${rbNeed(B)}<div class="bt kis">${B('rb:v-', 'Nur aus Text', v ? '' : 'on', busy)}${B('rb:v-vorl', 'Nach Vorlage', v ? 'on' : '', busy)}</div>${v ? rbWell(B) + rbKraftHtml() : ''}${Se('rm', 'Womit?', L)}${rbFarbHtml(B)}${KI.stn ? rbStilHtml(B, Se) : v ? '' : `<div class="bt">${B('rb:stil', 'Eigener Stil …')}</div>`}`; }
function rbMount() {
  const F = $('#ki'), r = $('#ki_rst'); if (r) r.addEventListener('input', () => { r.nextElementSibling.value = r.value + ' %'; }); for (const n of F.querySelectorAll('[data-rf]')) n.addEventListener('input', () => { if (n.dataset.rf === 'hg') KI.rcg0 = n.value; else KI.rcf[+n.dataset.rf] = n.value; });
  const h = $('#rb_hg'); if (h) h.onchange = () => { KI.rcg0 = h.checked ? '#ffffff' : ''; kiDraw(); };
}
async function rbDo(b) {
  if (b.startsWith('v-')) { KI.rv = b.slice(2); KI.stn = false; delete KI.err.bild; if (KI.rv && !KI.src) try { await kiFromSel(); } catch (e) { console.warn(e); } return kiDraw(); }
  if (b === 'stil') { if (KI.tab === 'vec') { KI.stm = 'recraftv4_styles_vector'; KI.tab = 'bild'; KI.bq = 'rc'; } KI.rv = ''; KI.stn = true; return kiDraw(); } if (b === 'szu') { KI.stn = false; delete KI.err.stil; return kiDraw(); } if (b === 'sneu') return rbStilNeu();
  if (b.startsWith('x-')) { KI.stb.splice(+b.slice(2), 1); return kiDraw(); } if (b.startsWith('weg-')) { KI.stl.splice(+b.slice(4), 1); rbStilKeep(); if (!rbStil(KI.vm) && !RCT[KI.vm]) KI.vm = 'recraftv4_1_vector'; return kiDraw(); }
  if (b === 'ssel' || b === 'sfile') { const alt = KI.src; delete KI.err.stil; try { if (b === 'ssel') { if (!await kiFromSel()) throw new KiErr('In der Zeichnung ist nichts ausgewählt. Bitte das Fenster schließen, ein Bild oder Objekt anklicken und wiederkommen.'); KI.stb.push({ c: KI.src.c, url: KI.src.url }); } else { const f = await pickFile('image/png,image/jpeg,image/webp,image/gif,image/svg+xml'); if (!f) return; let c; try { c = await kiBlobCvs(f); } catch { throw new KiErr('Diese Datei ist kein lesbares Bild.'); } KI.stb.push({ c, url: kiThumb(c) }); } } catch (e) { if (!(e instanceof KiErr)) throw e; KI.err.stil = e; } finally { KI.src = alt; } return kiDraw(); }
  if (b === 'fneu') KI.rcf.push('#2266cc'); if (b === 'fweg') KI.rcf = []; if (b === 'fsel') { const L = [...new Set([...JSON.stringify(S()).matchAll(/"(?:color|c)":"(#[0-9a-f]{6})/gi)].map(m => m[1].toLowerCase()))].slice(0, 10); if (!L.length) return toast('In der Auswahl sind keine Farben. Bitte zuerst Objekte in der Zeichnung auswählen.'); KI.rcf = L; } kiDraw();
}
