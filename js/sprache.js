'use strict';
/* Sprachen der Oberfläche. Im Programm steht alles auf Deutsch. Beim Anzeigen ersetzt ein Beobachter die Texte durch die Übersetzung aus sprachen/.
   sprachen/de.js enthält die deutschen Texte, die anderen Dateien dieselbe Liste in derselben Reihenfolge. {0}, {1} … stehen für Einsetzungen.
   Was in der Zeichnung steht (#art) und was in Textfeldern getippt wird, bleibt immer unberührt. */
const SPN = { de: 'Deutsch', en: 'English', fr: 'Français', it: 'Italiano', sr: 'Srpskohrvatski (latinica)', sc: 'Српскохрватски (ћирилица)' }, SPLOC = { de: 'de-CH', en: 'en', fr: 'fr-CH', it: 'it-CH', sr: 'sr-Latn', sc: 'sr-Cyrl' }, SPKEY = 'freihand-sprache';
const SPD = window.SPRACHEN || {}, SPHAS = k => k === 'de' || !!SPD[k === 'sc' ? 'sr' : k];
let LANG = (() => { let v = ''; try { v = localStorage.getItem(SPKEY) || ''; } catch { } if (SPN[v] && SPHAS(v)) return v; for (const q of navigator.languages || [navigator.language || 'de']) { const l = q.toLowerCase(), k = /^(sr|sh|bs|hr|cnr|me)\b/.test(l) ? (/cyrl|^sr(-rs|-me|-ba)?$/.test(l) ? 'sc' : 'sr') : l.slice(0, 2); if (SPN[k] && SPHAS(k)) return k; } return SPHAS('en') ? 'en' : 'de'; })();
const spLoc = () => LANG === 'de' ? 'de' : SPLOC[LANG], locNum = (n, o) => Number(n).toLocaleString(spLoc(), o);
/* Latein zu Kyrillisch. Eigennamen, Abkürzungen, Dateiendungen und Tasten bleiben lateinisch. */
const SPLAT = new Set(('YugoArt After Effects Chrome Edge Lottie Mac Cmd Backspace Delete Blob InDesign Inkscape onFrame onKey onScene touches every after random log if let const for function async await Flash JavaScriptu Flashu content Phaser Godot Unity GameMaker Sprite sprite Mode Multiple Single Slice Grid By Cell Size Assets Inspector Editor vorschau JavaScript Yugoart FreeHand Illustrator Photoshop Fireworks CorelDRAW Adobe Safari Blender Hugging Face Pollinations Cloudflare Recraft Kenney Quaternius Klein FLUX.2 FireRed Edit Image Workers Worker Pages Create Token create token application Hello World Deploy Settings Bindings Add code Code Read Compression Fast Stable Unlimited Look Lookup Color Shape Builder Mesh Trace Blend Brush Pen Calligraphic Width Contour Pro Coated Uncoated Black Yellow Web Ctrl Alt Shift Enter Esc Del Tab Maj Bearer Apache License Lab Duplex Draco Dithering Splines Browser Icon Pathfinder Letter PostScript glTF Sketchfab Objaverse Amazon Interleaved Compatible File Objects Space Separation DeviceN English Français Italiano Arial Inter Author Authorization cube cdr psd obj json html icc pollinations recraft claude dev workers schnitt beschnitt Story dog chair car GitHub EDÖB Hund d.o.o by px pt mm cm dpi ms hf_ sk_ workers.dev recraft.ai claude.ai pollinations.ai').split(' ')), SPCY = { Mockup: 'Мокап', mockup: 'мокап', Scribble: 'Скрибл', scribble: 'скрибл', Glitch: 'Глич', Knockout: 'Нокаут', dithering: 'дитеринг', Dithering: 'Дитеринг', SAD: 'САД', KI: 'КИ', AI: 'АИ', IP: 'IP', X: 'X', Y: 'Y', Z: 'Z' }, SPAB = { a: 'а', b: 'б', v: 'в', g: 'г', d: 'д', 'đ': 'ђ', e: 'е', 'ž': 'ж', z: 'з', i: 'и', j: 'ј', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', r: 'р', s: 'с', t: 'т', 'ć': 'ћ', u: 'у', f: 'ф', h: 'х', c: 'ц', 'č': 'ч', 'š': 'ш' }, SPDI = { lj: 'љ', nj: 'њ', 'dž': 'џ' };
const spWord = w => {
  if (SPCY[w]) return SPCY[w]; if (SPLAT.has(w) || /[qwxyQWXY\d_@/\\]/.test(w) || w.length > 1 && w === w.toUpperCase()) return w;
  return w.replace(/lj|nj|dž|./gi, (m, i) => { const l = m.toLowerCase(), c = l === 'nj' && /injekc|konj[uú]n/i.test(w) ? 'нј' : l === 'dž' && /^(nadž|podž|odž)/i.test(w) ? 'дж' : SPDI[l] || SPAB[l]; return !c ? m : m[0] === m[0].toUpperCase() && m[0] !== m[0].toLowerCase() ? c.toUpperCase().slice(0, 1) + c.slice(1) : c; });
};
/* einzelner Großbuchstabe mitten im Satz ist eine Taste (R, V, Strg + G) und bleibt lateinisch */
const spTas = (m, s, i) => /^[A-Z]$/.test(m) && /[^\s„“«]/.test(s.slice(0, i)) && !/[.!?:›][\s„“«]*$/.test(s.slice(0, i));
const spCyr = s => s.replace(/\{\d+\}|https?:\S+|\.[a-z0-9]{2,5}\b(?=[\s,.)“”»;:]|$)|[\p{L}\d_@/\\]+(?:\.(?:ai|dev|o\.o|\d)\b)*/gu, (m, i) => /^[{.]|^http/.test(m) || spTas(m, s, i) ? m : m.includes('/') && !/^\/|\/$/.test(m) ? m.split('/').map(spWord).join('/') : spWord(m));
/* Tasten */
const SPTA = { en: { Strg: 'Ctrl', Umschalt: 'Shift', Entf: 'Del', Leertaste: 'Space', Doppelklick: 'Double-click', Eingabe: 'Enter' }, fr: { Strg: 'Ctrl', Umschalt: 'Maj', Entf: 'Suppr', Leertaste: 'Espace', Doppelklick: 'Double-clic', Eingabe: 'Entrée' }, it: { Strg: 'Ctrl', Umschalt: 'Maiusc', Entf: 'Canc', Leertaste: 'Spazio', Doppelklick: 'Doppio clic', Eingabe: 'Invio' }, sr: { Strg: 'Ctrl', Umschalt: 'Shift', Entf: 'Del', Leertaste: 'Razmak', Doppelklick: 'Dvoklik', Eingabe: 'Enter' } };
let SPM = null, SPP = [], SPC = new Map(); const SPMISS = new Set();
function spLoad() {
  SPC = new Map(); SPM = null; SPP = []; const k = LANG === 'sc' ? 'sr' : LANG, A = SPD.de, B = SPD[k]; if (k === 'de' || !A || !B) return; SPM = new Map();
  const G = []; A.forEach((a, i) => { let b = B[i]; if (!b) return; if (LANG === 'sc') b = spCyr(b); SPM.set(a, b); if (!/\{\d+\}/.test(a)) return; G.push([a, b]); const P = a.split(/\{(\d+)\}/), L = P.filter((_, j) => !(j & 1)), n = L.join('').replace(/[^\p{L}\d]/gu, '').length; if (n < 2) return; const lit = L.reduce((x, y) => y.length > x.length ? y : x, ''); SPP.push({ n, lit, re: new RegExp('^' + P.map((p, j) => j & 1 ? '([\\s\\S]*?)' : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('') + '$'), ix: P.filter((_, j) => j & 1), b }); }); SPP.sort((x, y) => y.n - x.n);
  /* Stücke zwischen den Einsetzungen: gebraucht, wo dazwischen ein Link oder Knopf steht */
  for (const [a, b] of G) { const x = a.split(/\{(\d+)\}/), y = b.split(/\{(\d+)\}/); if (x.length !== y.length || x.some((v, i) => i & 1 && v !== y[i])) continue; x.forEach((v, i) => { v = v.trim(); if (!(i & 1) && (v.replace(/[^\p{L}]/gu, '').length > 6 && v.includes(' ') || /^, \p{L}{4}/u.test(v)) && !SPM.has(v)) SPM.set(v, y[i].trim()); }); }
}
const spKeys = s => { const t = SPTA[LANG === 'sc' ? 'sr' : LANG]; if (!t) return null; let hit = 0; const o = s.split(/(\s*\+\s*|\s+)/).map(w => t[w] ? (hit++, t[w]) : w); return hit && o.every((w, i) => t[s.split(/(\s*\+\s*|\s+)/)[i]] || !/\p{L}{2}/u.test(w)) ? o.join('') : null; };
const SPSUF = /^([\s\S]+?)(\s*[.,:;…)*“”]+|\s+[\d.,]+\s*\S{0,2}|\s*[:·×=]?\s*[\d.,]+\s*%?|\s+(?:%|°|px|pt|dpi|[XYZ]|[XYZ] [%°]|\((?:mm|cm|pt|px|ms|%|°|[XYZ]|\{0\})\)))$/;
function spCore(s, dep) {
  const x = SPM.get(s); if (x !== undefined) return x; if (!/\p{L}{2}/u.test(s)) return s; if (/^([A-Z\d]{2,5}|mm|cm|pt|px|in|YugoArt)$/.test(s)) return s; const k = spKeys(s); if (k) return k; if (dep > 5) return null;
  { const z = /^([\s\S]+?)([.,:;…)]|\s…)$/.exec(s), y = z && SPM.get(z[1]); if (y !== undefined && y !== null) return y + z[2]; }
  for (let a = s, e = '', z; (z = SPSUF.exec(a)); ) { a = z[1]; e = z[2] + e; const y = SPM.get(a); if (y !== undefined) return y + e; }
  { const z = /^([\s\S]+?)(\s*…)$/.exec(s), q = z && spCore(z[1], dep + 1); if (q) return q + z[2]; }
  /* zuerst ein Muster, bei dem auch alles Eingesetzte bekannt ist; sonst am Ende das beste Muster mit unbekanntem Rest, etwa einem Namen */
  let alt = null, tr = 0; for (const p of SPP) { if (!s.includes(p.lit)) continue; const m = p.re.exec(s); if (!m) continue; let ok = 1; const o = p.b.replace(/\{(\d+)\}/g, (_, n, at) => { const i = p.ix.indexOf(n), v = i < 0 ? '' : m[i + 1]; if (!/\p{L}{2}/u.test(v)) return v; let q = spCore(v.trim(), dep + 2); if (q === null) ok = 0; else if (/[\p{L}\d}],? $/u.test(p.b.slice(0, at)) && q !== 'YugoArt' && /^\p{Lu}\p{Ll}/u.test(q) && /^\p{L}+$/u.test(v.trim().replace(/\u200b/g, ''))) q = q[0].toLowerCase() + q.slice(1); return v.replace(v.trim(), () => q ?? v.trim()); }); if (ok) return o; if (p.n > 4 && (alt === null || alt.n < p.n)) alt = { n: p.n, o }; if (++tr > 6) break; }
  if (alt && !/[.!?]\s+\S/.test(s)) return alt.o; const rest = spRest(s, dep); return rest ?? alt?.o ?? null;
}
function spRest(s, dep) {
  let m; if ((m = /^([\d.,’'\u00a0\s×–−+-]+)(\s+)([\s\S]+)$/.exec(s))) { const q = spCore(m[3], dep + 1); if (q !== null) return m[1] + m[2] + q; }
  if ((m = /^([,.;:·(+„“>#*]\s*)([\s\S]+)$/.exec(s))) { const q = spCore(m[2], dep + 1); if (q !== null) return m[1] + q; }
  if (!/ · \S/.test(s) && (m = SPSUF.exec(s))) { const q = spCore(m[1], dep + 1); if (q !== null) return q + m[2]; }
  /* mehrere Sätze: möglichst lange Folgen suchen, die als Ganzes in der Liste stehen */
  const Z = s.split(/(?<=[.!?…“])\s+/); if (Z.length > 1 && Z.length < 60) {
    const O = []; let hit = 0; for (let i = 0; i < Z.length;) { let j = Z.length, q; for (; j > i; j--) { const w = Z.slice(i, j).join(' '); if (j - i === Z.length) continue; q = SPM.get(w); if (q === undefined) { const v = SPM.get(w.replace(/[.:]$/, '')); if (v !== undefined) q = v + (/[.:]$/.test(w) ? w.slice(-1) : ''); else { const u = SPM.get(w + '.'); if (u !== undefined) q = u.replace(/\.$/, ''); } } if (q !== undefined) break; } if (q === undefined) { j = i + 1; q = spCore(Z[i], dep + 1); if (q === null) { q = Z[i]; } else hit++; } else hit++; O.push(q); i = j; } if (hit) return O.join(' ');
  }
  for (const re of [/(\s·\s)/, /(:\s)/, /(,\s|\s\(|\)\s?)/, /(\s›\s)/]) { const a = s.split(re); if (a.length < 3) continue; let hit = 0; const o = a.map((w, i) => { if (i & 1 || !/\p{L}{2}/u.test(w)) return w; const q = spCore(w, dep + 1); if (q !== null) hit++; return q ?? w; }); if (hit) return o.join(''); }
  return null;
}
/* Deutschen Text in die gewählte Sprache übersetzen. Unbekanntes bleibt stehen. */
function spT(s, dep = 0) {
  if (!SPM || !s) return s; const c = SPC.get(s); if (c !== undefined) return c; const a = /^\s*/.exec(s)[0], b = s.length > a.length ? /\s*$/.exec(s)[0] : '', w = s.slice(a.length, s.length - b.length).replace(/[ \n\r\t]+/g, ' '); let o = s;
  if (w && w.length < 6000) { const q = spCore(w, dep); if (q === null) { if (SPMISS.size < 4000) SPMISS.add(w); } else o = a + q + b; } if (SPC.size > 6000) SPC.clear(); SPC.set(s, o); return o;
}
/* ---------- Anzeige ---------- */
const SPAT = ['title', 'placeholder', 'aria-label', 'alt', 'label'], spOrg = new WeakMap(), spSkip = 'textarea,pre,script,style,#art,[data-roh]';
const spNode = n => { const v = n.data, r = spOrg.get(n); const de = r && r.o === v ? r.de : v, o = spT(de); if (o !== de || r) spOrg.set(n, { de, o }); if (o !== v) n.data = o; };
const spAttr = (e, k) => { const v = e.getAttribute(k); if (!v) return; let r = spOrg.get(e); const c = r?.[k], de = c && c.o === v ? c.de : v, o = spT(de); if (o !== de || c) { if (!r) spOrg.set(e, r = {}); r[k] = { de, o }; } if (o !== v) e.setAttribute(k, o); };
function spWalk(n) {
  if (n.nodeType === 3) { if (!n.parentElement?.closest(spSkip)) spNode(n); return; } if (n.nodeType !== 1) return; if (n.closest('#art,[data-roh]')) return;
  for (const k of SPAT) if (n.hasAttribute(k)) spAttr(n, k); for (const e of n.querySelectorAll('[title],[placeholder],[aria-label],[alt],[label]')) for (const k of SPAT) if (e.hasAttribute(k) && !e.closest('#art,[data-roh]')) spAttr(e, k);
  if (n.closest(spSkip)) return; const w = document.createTreeWalker(n, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: q => q.nodeType === 1 ? (q.matches(spSkip) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP) : NodeFilter.FILTER_ACCEPT }), L = []; while (w.nextNode()) L.push(w.currentNode); L.forEach(spNode);
}
const spObs = new MutationObserver(R => { if (!SPM) return; for (const r of R) { if (r.type === 'childList') { if (r.addedNodes.length && !r.target.closest?.('#art')) r.addedNodes.forEach(spWalk); } else if (r.type === 'characterData') spWalk(r.target); else if (!r.target.closest('#art,[data-roh]')) spAttr(r.target, r.attributeName); } });
spObs.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: SPAT });
/* ---------- Auswahl in der Kopfzeile ---------- */
const spSel = document.querySelector('#lang select'), spMark = () => { if (!spSel) return; spSel.value = LANG; spSel.previousElementSibling.textContent = { de: 'DE', en: 'EN', fr: 'FR', it: 'IT', sr: 'SR', sc: 'СР' }[LANG]; };
if (spSel) { for (const k in SPN) if (SPHAS(k)) spSel.add(new Option(SPN[k], k)); spSel.onchange = () => setLang(spSel.value); spMark(); }
function setLang(k) { if (!SPN[k]) return; LANG = k; try { localStorage.setItem(SPKEY, k); } catch { } spLoad(); spApply(); if (typeof refresh === 'function') refresh(); requestAnimationFrame(spFit); }
/* Menüzeile enger setzen, wenn die Wörter länger sind als der Platz */
function spFit() { const t = document.querySelector('#top'), m = document.querySelector('#menus'); if (!t || !m) return; t.classList.remove('eng', 'eng2', 'eng3'); for (const c of ['eng', 'eng2', 'eng3']) { if (m.scrollWidth <= m.clientWidth + 1) return; t.classList.add(c); } }
addEventListener('resize', spFit); addEventListener('load', spFit); document.fonts?.ready.then(spFit);
function spApply() { spMark();
  document.documentElement.lang = { sr: 'sr-Latn', sc: 'sr-Cyrl' }[LANG] || LANG; const w = SPM; if (!w) SPM = new Map(); /* Deutsch: gemerkte Vorlagen zurückholen */
  if (!w) { const back = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT); let n; while ((n = back.nextNode())) { const r = spOrg.get(n); if (!r) continue; if (n.nodeType === 3) { if (r.o === n.data) n.data = r.de; } else for (const k of SPAT) if (r[k] && n.getAttribute(k) === r[k].o) n.setAttribute(k, r[k].de); } SPM = null; } else spWalk(document.documentElement);
  if (ANG?.name) document.title = ANG.name + ' ' + spT('Zeichenprogramm') + (ANG.zusatz || '');
}
spLoad(); spApply();
