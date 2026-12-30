'use strict';
/* Ladebalken beim Öffnen und Importieren: Dateiname, aktueller Schritt, Prozent und Abbrechen.
   importFiles meldet die Datei an (ladeAuf), die Leser melden ihre Schritte mit lade(). Ohne angemeldete Datei tut lade() nichts,
   die Leser lassen sich also auch einzeln aufrufen. Große Dateien zeigen den Balken sofort, kleine erst, wenn es länger dauert. */
let LD = null; const LDBIG = 1.5e6;
class LadeStopp extends Error { constructor() { super('Abgebrochen'); this.stopp = true; } }
const ladeBox = document.createElement('div'); ladeBox.id = 'lade'; ladeBox.hidden = true; ladeBox.innerHTML = '<div role="dialog" aria-modal="true" aria-labelledby="ld_h"><h2 id="ld_h"></h2><p id="ld_n" data-roh></p><div class="ldb"><progress id="ld_p" max="1" value="0"></progress><i></i></div><p class="lds"><span id="ld_s" role="status"></span><b id="ld_z" data-roh></b></p><p id="ld_d" data-roh></p><div class="bt"><button type="button" id="ld_x">Abbrechen</button></div></div>'; document.body.append(ladeBox);
const ldMB = n => (n / 1048576).toLocaleString(spLoc(), { maximumFractionDigits: n < 1e7 ? 1 : 0 }) + ' MB';
/* no und of: Nummer der Datei, wenn mehrere auf einmal kommen */
function ladeAuf(f, into, no = 0, of = 1, h = '') { ladeZu(); LD = { h, name: f.name || 'Bild', size: f.size || 0, into, no, of, f: 0, s: 'Datei wird gelesen', d: '', t: performance.now(), stop: false, back: document.activeElement }; const L = LD; if (L.size > LDBIG) ladeZeig(); else L.w = setTimeout(() => LD === L && ladeZeig(), 350); }
function ladeZeig() { if (!LD) return; clearTimeout(LD.w); LD.on = true; $('#toast').hidden = true; $('#ld_h').textContent = LD.h || (LD.into ? 'Datei wird importiert' : 'Datei wird geöffnet'); $('#ld_n').textContent = LD.name + (LD.size > 1e5 ? ' · ' + ldMB(LD.size) : '') + (LD.of > 1 ? ` · ${LD.no + 1} / ${LD.of}` : ''); $('#ld_x').disabled = false; ladeBox.hidden = false; $('#app').inert = true; $('#ld_x').focus(); ladeMal(); }
function ladeMal() { const p = Math.round(LD.f * 100); $('#ld_p').value = LD.f; $('#ld_z').textContent = p + ' %'; const s = $('#ld_s'); if (s._s !== LD.s + LANG) { s._s = LD.s + LANG; s.textContent = LD.s; } $('#ld_d').textContent = LD.d; }
function ladeZu() { if (!LD) return; const L = LD; clearTimeout(L.w); LD = null; if (!L.on) return; ladeBox.hidden = true; $('#app').inert = false; if (L.back?.isConnected) L.back.focus?.({ preventScroll: true }); }
/* Den Browser einmal zeichnen lassen. In einem verdeckten Reiter gibt es kein Bild, darum zusätzlich die Uhr */
const ladePause = () => new Promise(r => { const t = setTimeout(r, 80); if (!document.hidden) requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); r(); })); });
/* Neuer Stand: s = Schritt, f = Anteil 0 bis 1, d = Einzelheit (etwa der Ebenenname). Wirft LadeStopp nach „Abbrechen“ */
async function lade(s, f, d = '') {
  const L = LD; if (!L) return; if (L.stop) throw new LadeStopp(); const neu = s !== L.s; L.s = s; if (f !== undefined) L.f = clamp(Math.max(L.f, f), 0, 1); L.d = d; if (!L.on && performance.now() - L.t > 350) ladeZeig(); if (!L.on) return;
  const t = performance.now(); if (!neu && t - (L.p || 0) < 60) return; ladeMal(); await ladePause(); L.p = performance.now(); if (L.stop) throw new LadeStopp();
}
/* Lesefortschritt von readAs: das erste Zehntel des Balkens */
const ladeLies = e => { if (LD && e.lengthComputable && LD.f <= .1) { LD.f = Math.max(LD.f, .1 * e.loaded / e.total); LD.d = LD.size > 1e6 ? `${ldMB(e.loaded)} / ${ldMB(e.total)}` : ''; if (LD.on) ladeMal(); } };
/* Hinweis am unteren Rand nur, wenn der Balken nicht schon alles sagt */
const ladeSag = s => { if (!LD || !LD.on) toast(s); };
/* Eine Rückfrage kommt dazwischen: Balken so lange weg */
async function ladeFrage(p) { const L = LD, on = L?.on; if (L) { clearTimeout(L.w); L.frage = true; } if (on) { ladeBox.hidden = true; $('#app').inert = false; } try { return await p(); } finally { if (L && LD === L) { L.frage = false; L.t = performance.now(); if (on) { ladeBox.hidden = false; $('#app').inert = true; } } } }
$('#ld_x').onclick = () => { if (!LD) return; LD.stop = true; $('#ld_x').disabled = true; LD.s = 'Wird abgebrochen …'; LD.d = ''; ladeMal(); };
addEventListener('keydown', e => { if (!LD?.on || LD.frage) return; if (e.key === 'Escape') { e.preventDefault(); $('#ld_x').click(); } if (e.key !== 'Tab' && e.key !== 'Enter' && e.key !== ' ') { e.stopImmediatePropagation(); if (e.ctrlKey || e.metaKey) e.preventDefault(); } }, true);
for (const t of ['drop', 'paste']) addEventListener(t, e => { if (LD?.on && !LD.frage) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
