/* Paletten und 3D-Leiste in der Breite ziehen, die Höhe zwischen oberer und unterer Palette teilen. Gemerkt wird auf diesem Gerät */
const PAL = (() => { const d = { w: 288, r: .575, w3: 280 }; try { const s = JSON.parse(localStorage.getItem('freihand-paletten')); for (const k in d) if (Number.isFinite(s?.[k])) d[k] = s[k]; } catch { } return d; })();
const palMax = left => Math.max(240, Math.min(760, innerWidth <= 640 ? innerWidth * .94 : innerWidth - left)), PALZ = { w: () => [240, palMax(320)], w3: () => [220, palMax(400)], r: () => [.12, .88] }, PALD = { w: 288, r: .575, w3: 280 };
function palSet(k, v, save) {
  const [a, b] = PALZ[k](), S = document.documentElement.style; v = clamp(v, a, b); if (save !== undefined) PAL[k] = v; if (k === 'r') { S.setProperty('--dt', v + 'fr'); S.setProperty('--db', 1 - v + 'fr'); } else S.setProperty(k === 'w' ? '--dw' : '--d3w', v + 'px');
  $$(`[data-pal="${k}"]`).forEach(n => { n.setAttribute('aria-valuenow', Math.round(k === 'r' ? v * 100 : v)); n.setAttribute('aria-valuemin', k === 'r' ? 12 : a); n.setAttribute('aria-valuemax', Math.round(k === 'r' ? 88 : b)); }); if (save) try { localStorage.setItem('freihand-paletten', JSON.stringify(PAL)); } catch { }
}
const palAll = () => { for (const k in PALZ) palSet(k, PAL[k]); }, palGrip = (k, l) => `<div data-pal="${k}" class="grip ${k === 'r' ? 'gh' : 'gw'}" role="separator" tabindex="0" aria-orientation="${k === 'r' ? 'horizontal' : 'vertical'}" aria-label="${l}" title="Ziehen ändert die Größe, Doppelklick stellt sie zurück"></div>`;
$('#pa').insertAdjacentHTML('beforebegin', palGrip('w', 'Breite der Paletten')); $('#pb').insertAdjacentHTML('beforebegin', palGrip('r', 'Höhe der Paletten')); palAll(); addEventListener('resize', palAll);
{
  let G = null; const now = k => { const [a, b] = PALZ[k](); return clamp(PAL[k], a, b); };
  addEventListener('pointerdown', e => { const n = e.target.closest?.('[data-pal]'); if (!n || e.button) return; e.preventDefault(); e.stopPropagation(); const k = n.dataset.pal, D1 = $('#dock').getBoundingClientRect(); G = { k, n, id: e.pointerId, x: e.clientX, y: e.clientY, v: now(k), h: D1.height }; try { n.setPointerCapture(e.pointerId); } catch { } n.classList.add('on'); }, true);
  addEventListener('pointermove', e => { if (!G || e.pointerId !== G.id) return; e.stopPropagation(); palSet(G.k, G.k === 'r' ? G.v + (e.clientY - G.y) / G.h : G.v + G.x - e.clientX, false); }, true);
  const end = e => { if (!G || e.pointerId !== G.id) return; G.n.classList.remove('on'); palSet(G.k, PAL[G.k], true); G = null; }; addEventListener('pointerup', end, true); addEventListener('pointercancel', end, true);
  addEventListener('dblclick', e => { const k = e.target.dataset?.pal; if (k) { e.stopPropagation(); palSet(k, PALD[k], true); } }, true);
  addEventListener('keydown', e => { const k = e.target.dataset?.pal; if (!k) return; const s = k === 'r' ? { ArrowUp: -.03, ArrowDown: .03 }[e.key] : { ArrowLeft: 16, ArrowRight: -16 }[e.key]; if (s) { e.preventDefault(); e.stopPropagation(); palSet(k, now(k) + s, true); } }, true);
}
