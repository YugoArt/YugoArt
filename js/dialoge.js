/* Dialogfenster an der Titelleiste verschieben. Der Platz gilt je Fenster bis zum Neuladen, Doppelklick stellt ihn zurück */
{
  const MEM = {}; let G = null, key = ''; /* Überschrift beim Öffnen, später kann sie übersetzt sein */ const head = () => dlg.classList.contains('d3w') ? null : dlg.querySelector('h2');
  const clear = () => { for (const k of ['left', 'top', 'right', 'bottom', 'margin', 'maxHeight']) dlg.style[k] = ''; dlg.classList.remove('moved'); };
  /* Ragt das Fenster unten hinaus, wird es kürzer und rollt, damit die Knöpfe erreichbar bleiben.
     Von der Titelleiste bleibt immer genug sichtbar, um das Fenster wieder zu fassen */
  const put = (x, y) => { x = clamp(x, 90 - dlg.offsetWidth, innerWidth - 90); y = clamp(y, 0, Math.max(0, innerHeight - 40)); Object.assign(dlg.style, { left: x + 'px', top: y + 'px', right: 'auto', bottom: 'auto', margin: '0', maxHeight: Math.max(180, innerHeight - y - 12) + 'px' }); dlg.classList.add('moved'); return [x, y]; };
  const place = () => { G = null; clear(); const h = head(); if (!dlg.open || !h) return; key = h.textContent; const p = MEM[key]; if (p) put(p[0], Math.min(p[1], Math.max(0, innerHeight - dlg.offsetHeight - 12))); };
  new MutationObserver(place).observe(dlg, { attributes: true, attributeFilter: ['open'] });
  addEventListener('resize', () => { const p = dlg.open && dlg.classList.contains('moved') && MEM[key]; if (p) put(...p); });
  const grab = e => { const h = head(); return h && h.contains(e.target) && !e.target.closest('button,input,select,a') ? h : null; };
  dlg.addEventListener('pointerover', e => { const h = grab(e); if (h && !h.title) h.title = 'Ziehen verschiebt das Fenster, Doppelklick stellt es zurück'; });
  dlg.addEventListener('pointerdown', e => { const h = grab(e); if (!h || e.button || G) return; e.preventDefault(); const r = dlg.getBoundingClientRect(); G = { h, id: e.pointerId, x: e.clientX, y: e.clientY, l: r.left, t: r.top, on: false }; try { h.setPointerCapture(e.pointerId); } catch { } });
  dlg.addEventListener('pointermove', e => { if (!G || e.pointerId !== G.id) return; const dx = e.clientX - G.x, dy = e.clientY - G.y; if (!G.on && Math.hypot(dx, dy) < 3) return; G.on = true; MEM[key] = put(G.l + dx, G.t + dy); });
  for (const t of ['pointerup', 'pointercancel']) dlg.addEventListener(t, e => { if (G && e.pointerId === G.id) G = null; });
  dlg.addEventListener('dblclick', e => { if (grab(e)) { delete MEM[key]; clear(); } });
}
