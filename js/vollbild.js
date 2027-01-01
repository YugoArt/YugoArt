/* Vollbild: das Programm füllt den Bildschirm ohne Browserleisten. Nur Zeichenfläche: Menü, Werkzeuge und Paletten weg, die Zeichnung bleibt an ihrem Platz */
const vbRoot = document.documentElement, vbEl = () => document.fullscreenElement || document.webkitFullscreenElement || null, vbCan = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled), vbSolo = () => $('#app').classList.contains('solo');
function vbSetSolo(on) {
  if (on === vbSolo()) return; closeMenus(); const x0 = stage.getBoundingClientRect(); $('#app').classList.toggle('solo', on); $('#vbback').hidden = !on; const x1 = stage.getBoundingClientRect();
  view.x += (x1.left - x0.left) / view.z; view.y += (x1.top - x0.top) / view.z; if (!on) spFit(); pipShut(); pipSync(); redraw();
}
async function vbToggle() {
  if (vbEl()) return void await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  if (!vbCan()) { vbSetSolo(!vbSolo()); if (vbSolo()) toast('Vollbild ist hier gesperrt. Dafür sind Menü und Paletten jetzt ausgeblendet.'); return; }
  try { await (vbRoot.requestFullscreen ? vbRoot.requestFullscreen({ navigationUI: 'hide' }) : vbRoot.webkitRequestFullscreen()); } catch { return toast('Der Browser hat das Vollbild nicht erlaubt'); }
  /* Escape bricht beim Zeichnen ab. Wo der Browser es zulässt, beendet erst langes Drücken das Vollbild */
  navigator.keyboard?.lock?.(['Escape']).catch(() => { });
}
{
  const b = $('#full'), show = () => { const on = !!vbEl(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); if (!on) navigator.keyboard?.unlock?.(); };
  for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, show);
  b.onclick = () => void vbToggle(); $('#vbback').onclick = () => vbSetSolo(false);
  MENUS.Ansicht.push(sep, ['Vollbild', 'F11', () => void vbToggle(), () => !!vbEl()], ['Nur Zeichenfläche', 'W', () => vbSetSolo(!vbSolo()), vbSolo]);
  addEventListener('keydown', e => {
    if (e.key === 'F11') { if (e.repeat || !vbCan() || !vbEl() && matchMedia('(display-mode: fullscreen)').matches) return; e.preventDefault(); e.stopPropagation(); return void vbToggle(); }
    if (e.key.toLowerCase() !== 'w' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e) || R3 || LD?.on) return; e.preventDefault(); vbSetSolo(!vbSolo());
  }, true);
}
