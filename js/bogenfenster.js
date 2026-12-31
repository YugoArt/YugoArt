'use strict';
/* Fenster „Bilderbogen für Spiele“. Zeichnen, Packen und Schreiben stehen in js/bilderbogen.js */
let boLive = null;
async function boAsk() {
  finishPen(); if (tedId) endText(); anStop(true); wetDry(); dlgDone?.(null); if (!boItems().length) return toast('Auf dieser Seite ist noch nichts, was in den Bilderbogen könnte');
  const S = doc.spiel ? boCheck(doc.spiel) : boNew(), wahl = [...ui.sel], o = S.o, mem = new Map(), namen = new Map(); if (o.was === 'auswahl' && !boFigs(S, wahl).length) o.was = 'einzeln'; if (!BOFEST[o.z].includes(o.lay)) o.lay = BOFEST[o.z][0];
  let R = null, P1 = null, run = 0, tm = 0, seite = 'bogen', bogen = 0, spiel = '', t0 = 0, raf = 0, busy = false; const d = () => doc.anim?.d || 5;
  const opt = (O, v) => Object.entries(O).map(([k, n]) => `<option value="${esc(k)}"${k === String(v) ? ' selected' : ''}>${n}</option>`).join(''), sl = (k, l, O) => `<label for="bo_${k}">${l}</label><select id="bo_${k}" data-o="${k}">${opt(O, o[k])}</select>`, nu = (k, l, a, b, s = 1) => `<label class="sel2"><span>${l}</span><input type="number" id="bo_${k}" data-o="${k}" min="${a}" max="${b}" step="${s}" value="${o[k]}"></label>`;
  dlg.innerHTML = `<form method="dialog" id="boo" novalidate><h2>Bilderbogen für Spiele</h2><div class="flg"><div class="boc"><div id="bo_w"><canvas id="bo_c" aria-label="Vorschau"></canvas><p id="bo_e" role="status" hidden></p><progress id="bo_p" max="1" value="0" hidden></progress></div><div class="bt sen"><span id="bo_t" class="bt" role="group" aria-label="Vorschau"></span><span id="bo_b" class="bt"></span><span class="sp"></span><span id="bo_i" class="note"></span></div>
    <p class="note" id="bo_h" hidden>Eine Bewegung liegt auf mehreren Bögen. PixiJS spielt sie so nicht vollständig ab. Bitte eine größere Seitenlänge oder eine kleinere Größe wählen.</p><h3>Bewegungen</h3><div id="bo_m"></div><div class="bt"><button type="button" id="bo_n">Bewegung dazu</button></div><h3>Figuren auf der Seite</h3><div id="bo_f"></div></div><div class="fls" id="bo_o"></div></div><menu><button type="button" data-x>Schließen</button><button class="pri" id="bo_ok" disabled>Speichern</button></menu></form>`;
  const figs = () => boFigs(S, wahl).map(f => ({ ...f, name: namen.get(f.id) ?? f.name }));
  const side = () => {
    const f = $('#bo_o'), y = f.scrollTop; f.innerHTML = `${sl('z', 'Für welches Programm', BOZIEL)}${BOFEST[o.z].length > 1 ? sl('lay', 'Anordnung', Object.fromEntries(BOFEST[o.z].map(k => [k, BOLAY[k]]))) : ''}
    ${sl('was', 'Was wird eine Figur', { einzeln: 'Jedes Objekt für sich', ...(wahl.length ? { auswahl: 'Die Auswahl zusammen' } : {}), seite: 'Die ganze Seite' })}
    <div class="se2">${nu('k', 'Größe (%)', 5, 1600)}${nu('fps', 'Bilder je Sekunde', 1, 60)}</div>
    ${o.was === 'seite' ? '' : sl('ort', 'Weg über die Seite', { bleibt: 'Mitzeichnen', x: 'Waagrecht weglassen, Figur läuft auf der Stelle', xy: 'Ganz weglassen' })}
    ${sl('piv', 'Drehpunkt', { fuss: 'Unten in der Mitte (Füße)', mitte: 'Mitte', ecke: 'Links oben' })}
    <h3>Maße des Bogens</h3>${o.lay === 'streifen' ? '' : nu('gap', 'Abstand zwischen den Bildern', 0, 64)}${o.lay === 'eng' ? nu('ex', 'Randpixel verlängern', 0, 8) : ''}${sl('max', 'Höchste Seitenlänge', { 1024: '1024 px', 2048: '2048 px', 4096: '4096 px', 8192: '8192 px' })}${o.lay === 'streifen' ? '' : `<label class="ck"><input type="checkbox" id="bo_pot" data-o="pot"${o.pot ? ' checked' : ''}><span>Seitenlängen 256, 512, 1024 …</span></label>`}`; f.scrollTop = y;
  };
  const z2 = v => String(+(+v).toFixed(2));
  const liste = () => {
    const F = figs(), mehr = o.was !== 'seite' && F.length > 1, w = { '': 'Alle Figuren' }; for (const f of F) if (!f.its.every(boStill)) w[f.id] = null;
    $('#bo_m').innerHTML = S.clips.length ? `<table><thead><tr><th>Name</th><th>Von (s)</th><th>Bis (s)</th><th>In Schleife</th>${mehr ? '<th>Figur</th>' : ''}<th></th></tr></thead><tbody>${S.clips.map((c, i) => `<tr data-i="${i}"><td><input data-c="n" value="${esc(c.n)}" aria-label="Name"></td><td><input type="number" data-c="a" min="0" max="${d()}" step="0.1" value="${z2(c.a)}" aria-label="Von (s)"></td><td><input type="number" data-c="b" min="0" max="${d()}" step="0.1" value="${z2(c.b)}" aria-label="Bis (s)"></td><td><input type="checkbox" data-c="l"${c.l ? ' checked' : ''} aria-label="In Schleife"></td>${mehr ? `<td><select data-c="f" aria-label="Figur">${Object.keys(w).map(k => `<option value="${k}"${k === c.f ? ' selected' : ''}${k ? ' data-roh' : ''}>${k ? esc(F.find(f => f.id === k).name) : w[k]}</option>`).join('')}</select></td>` : ''}<td><button type="button" data-dc title="Bewegung löschen" aria-label="Bewegung löschen">×</button></td></tr>`).join('')}</tbody></table>` : `<p class="note">${anAny() ? 'Ohne Bewegung kommt von jeder Figur nur ein Bild auf den Bogen.' : 'Hier bewegt sich noch nichts. Jede Figur wird ein einzelnes Bild. Bewegungen legst du in der Zeitleiste an (F9).'}</p>`;
    $('#bo_n').hidden = !anAny();
    $('#bo_f').innerHTML = o.was === 'seite' ? '<p class="note">Die ganze Seite ist eine Figur, mit Kamera, falls es eine gibt.</p>' : `<div class="bof">${F.map(f => `<label><input type="checkbox" data-f="${f.id}"${S.aus.includes(f.id) ? '' : ' checked'} aria-label="In den Bilderbogen"><input data-fn="${f.id}" value="${esc(f.name)}" aria-label="Name der Figur"></label>`).join('')}</div>`;
  };
  /* ---------- Vorschau ---------- */
  const say = (t, p) => { const e = $('#bo_e'), q = $('#bo_p'); if (!e) return; e.hidden = !t; e.textContent = t || ''; q.hidden = p === undefined; if (p !== undefined) q.value = p; };
  const frei = () => { cancelAnimationFrame(raf); raf = 0; }, face = (cv, w, h, z) => { const W = $('#bo_w'), m = z || Math.min((W.clientWidth - 20) / w, (W.clientHeight - 20) / h, 4); cv.style.width = Math.max(1, w * m) + 'px'; cv.style.height = Math.max(1, h * m) + 'px'; cv.style.imageRendering = m > 1.5 ? 'pixelated' : ''; };
  const tabs = () => {
    $('#bo_t').innerHTML = [['bogen', 'Ganzer Bogen'], ['spiel', 'Abspielen']].map(([k, t]) => `<button type="button" data-s="${k}" class="${k === seite ? 'on' : ''}" aria-pressed="${k === seite}">${t}</button>`).join(''); const n = P1?.sheets.length || 0; if (bogen >= n) bogen = 0; if (!P1?.G.some(g => g.nm === spiel)) spiel = P1?.G.reduce((a, g) => !a || g.c.fr.length > a.c.fr.length ? g : a, null)?.nm || '';
    $('#bo_b').innerHTML = !P1 ? '' : seite === 'spiel' ? `<select id="bo_sp" aria-label="Bewegung" data-roh>${P1.G.map(g => `<option value="${g.nm}"${g.nm === spiel ? ' selected' : ''}>${g.nm}</option>`).join('')}</select>` : n > 1 ? `<button type="button" data-b="-1" aria-label="Zurückblättern" title="Zurückblättern">‹</button><output data-roh>${bogen + 1} / ${n}</output><button type="button" data-b="1" aria-label="Vorblättern" title="Vorblättern">›</button><span class="note" data-roh>${P1.names[bogen]} · ${P1.sheets[bogen].width} × ${P1.sheets[bogen].height} px</span>` : ''; if (P1 && seite === 'bogen' && P1.cells?.[bogen]) $('#bo_b').innerHTML += `${n > 1 ? '<span class="note">·</span>' : ''}<span class="note">Feld ${P1.cells[bogen].w} × ${P1.cells[bogen].h} px</span>`;
  };
  const mal = () => {
    frei(); const cv = $('#bo_c'); if (!cv) return; tabs(); if (!P1?.sheets.length) { cv.hidden = true; return; } cv.hidden = false; const g = cv.getContext('2d');
    if (seite === 'bogen') { const s = P1.sheets[bogen]; cv.width = s.width; cv.height = s.height; g.drawImage(s, 0, 0); face(cv, s.width, s.height); const q = Math.max(1, s.width / (parseFloat(cv.style.width) || 1)); g.strokeStyle = '#1f5fd166'; g.lineWidth = q; for (const f of P1.fr) if (f.s === bogen && !f.leer) g.strokeRect(f.x + q / 2, f.y + q / 2, f.w - q, f.h - q); return; }
    const L = P1.fr.filter(f => f.g.nm === spiel), a = L[0]; if (!a) return; cv.width = a.W; cv.height = a.H; face(cv, a.W, a.H); t0 = performance.now(); let alt = -1; const loop = L[0].g.c.loop, n = L.length;
    const tick = t => { if (!cv.isConnected) return; const i = Math.floor(Math.max(0, t - t0) / 1000 * R.fps), k = loop ? i % n : i % (n + Math.round(R.fps * .8)), j = Math.min(k, n - 1); if (j !== alt) { alt = j; const f = L[j]; g.clearRect(0, 0, a.W, a.H); if (!f.leer) g.drawImage(P1.sheets[f.s], f.x, f.y, f.w, f.h, f.ox, f.oy, f.w, f.h); } raf = requestAnimationFrame(tick); }; tick(t0);
  };
  const show = async () => {
    const n = ++run, ok = $('#bo_ok'); ok.disabled = true; say('Bilder werden gerechnet', 0); const S2 = clone(S); try {
      /* neue Namen schon beim Rechnen verwenden, ohne die Zeichnung anzurühren */
      const r = await boRender(S2, p => { if (n !== run || !$('#boo')) return false; say('Bilder werden gerechnet', p); return true; }, mem, { namen, wahl }); if (n !== run || !$('#boo') || !r) return; const p = boPack(r, S2.o); R = r; P1 = p; say(p.sheets.length ? '' : 'Es ist keine Figur ausgewählt');
      const uni1 = new Set(p.fr.map(f => [f.s, f.x, f.y].join())).size; $('#bo_i').innerHTML = p.sheets.length ? `<span>${p.fr.length === 1 ? 'Ein Bild' : `${p.fr.length} Bilder`}</span>${uni1 < p.fr.length ? `, <span>${uni1} verschiedene</span>` : ''} · ${p.sheets.length > 1 ? `<span>${p.sheets.length} Bögen</span>` : `<span data-roh>${p.sheets[0].width} × ${p.sheets[0].height} px</span>`}` : ''; ok.disabled = !p.sheets.length; $('#bo_h').hidden = o.z !== 'web' || p.G.every(g => new Set(p.fr.filter(f => f.g === g).map(f => f.s)).size < 2);
    } catch (e) { if (n !== run || !$('#boo')) return; console.warn(e); R = P1 = null; $('#bo_i').textContent = ''; say(e.message || 'Das hat nicht geklappt'); } mal();
  };
  const soon = (ms = 250) => { clearTimeout(tm); run++; $('#bo_ok').disabled = true; tm = setTimeout(() => { if ($('#boo')) void show(); }, ms); };
  /* Beim Schließen merkt sich die Zeichnung Bewegungen, Namen und Einstellungen */
  const keep = () => { let neu = false; for (const [id, n] of namen) { const it = find(id)?.it; if (it && ebName(it) !== n) { it.name = n; neu = true; } } const s = JSON.stringify(S); if (s !== JSON.stringify(doc.spiel) && (doc.spiel || s !== JSON.stringify(boNew()))) { doc.spiel = clone(S); neu = true; } if (neu) commit(); }, end = () => { dlgDone = null; run++; clearTimeout(tm); frei(); boLive = null; ro.disconnect(); dlg.close(); };
  dlgDone = () => { if (busy) return; keep(); end(); }; dlg.querySelector('[data-x]').onclick = () => dlgDone?.(); const ro = new ResizeObserver(() => mal());
  const F0 = $('#boo'); F0.onchange = e => {
    const n = e.target, k = n.dataset.o, num = v => parseFloat(String(v).replace(',', '.')); if (k) { o[k] = n.type === 'checkbox' ? n.checked : ['k', 'fps', 'gap', 'ex', 'max'].includes(k) ? num(n.value) : n.value; Object.assign(o, boCheck({ o }).o); if (!BOFEST[o.z].includes(o.lay)) o.lay = BOFEST[o.z][0]; side(); $('#bo_' + k)?.focus(); if (k === 'was') liste(); return soon(0); }
    const c = n.dataset.c, q = c && S.clips[n.closest('tr').dataset.i]; if (q) { if (c === 'l') q.l = n.checked; else if (c === 'f') q.f = n.value; else if (c === 'n') q.n = n.value.trim().slice(0, 60) || spT('Bewegung'); else { q[c] = +clamp(num(n.value) || 0, 0, d()).toFixed(3); if (q.b < q.a) c === 'a' ? q.b = q.a : q.a = q.b; } const i = n.closest('tr').dataset.i; liste(); $(`#bo_m [data-i="${i}"] [data-c="${c}"]`)?.focus(); return soon(0); }
    if (n.dataset.f) { S.aus = S.aus.filter(i => i !== n.dataset.f); if (!n.checked) S.aus.push(n.dataset.f); return soon(0); } if (n.dataset.fn) { const v = n.value.trim().slice(0, 60); if (v) namen.set(n.dataset.fn, v); else n.value = figs().find(f => f.id === n.dataset.fn)?.name || ''; liste(); return soon(0); }
    if (n.id === 'bo_sp') { spiel = n.value; mal(); }
  };
  F0.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.s) { seite = b.dataset.s; return mal(); } if (b.dataset.b) { const n = P1.sheets.length; bogen = (bogen + +b.dataset.b + n) % n; return mal(); }
    if (b.dataset.dc !== undefined) { S.clips.splice(b.closest('tr').dataset.i, 1); liste(); return soon(0); }
    if (b.id === 'bo_n') { const z = S.clips[S.clips.length - 1], a = z && z.b < d() - .05 ? z.b : 0; S.clips.push({ n: `${spT('Bewegung')} ${S.clips.length + 1}`, a, b: d(), l: true, f: '' }); liste(); const n = $('#bo_m tbody tr:last-child [data-c=n]'); n.focus(); n.select(); return soon(0); }
  };
  F0.onkeydown = e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); e.target.blur(); } };
  F0.onsubmit = async e => {
    e.preventDefault(); if (busy || !P1 || $('#bo_ok').disabled) return; busy = true; const b = $('#bo_ok'); b.disabled = true; b.textContent = 'Wird gespeichert …';
    try { const r = await boFiles(R, P1, o); if (await saveBlob(r.name, r.blob)) { keep(); toast(`${r.name} · ${mbOf(r.blob)}`); } } catch (x) { console.error(x); say(x.message || 'Das hat nicht geklappt'); } busy = false; if ($('#boo')) { b.disabled = false; b.textContent = 'Speichern'; }
  };
  side(); liste(); boLive = { S, namen, get R() { return R; }, get P() { return P1; } }; dlg.showModal(); ro.observe($('#bo_w')); void show();
}
