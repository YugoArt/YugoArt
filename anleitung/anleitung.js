'use strict';
/* Sprachwahl, Inhaltsverzeichnis, Suche und große Bilder der Anleitung */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], toc = $('#toc'), such = $('#such'), erg = $('#erg'), auf = $('#auf');
$('#spr').onchange = e => { try { localStorage.setItem('freihand-sprache', e.target.value); } catch { } location.href = e.target.value + '.html' + location.hash; };
$('#druck').onclick = async () => { const L = $$('main img'); for (const i of L) i.loading = 'eager'; await Promise.all(L.map(i => i.decode().catch(() => { }))); print(); };
/* Inhaltsverzeichnis auf schmalen Bildschirmen */
const klapp = on => { document.body.classList.toggle('offen', on); auf.setAttribute('aria-expanded', on); };
auf.onclick = () => klapp(!document.body.classList.contains('offen')); toc.onclick = e => { if (e.target.closest('a')) klapp(false); };
/* zeigt, wo man gerade liest */
const ziele = $$('main section[id]'), link = new Map($$('#toc a').map(a => [a.hash.slice(1), a])); let jetzt = null, warte = 0;
function stelle() {
  warte = 0; let z = ziele[0]; for (const s of ziele) if (s.getBoundingClientRect().top < 130) z = s; if (z === jetzt) return; jetzt = z;
  $$('#toc .an').forEach(a => { a.classList.remove('an'); a.removeAttribute('aria-current'); }); const a = link.get(z.id); if (!a) return; a.classList.add('an'); a.setAttribute('aria-current', 'true'); const k = a.closest('#toc>ol>li'); $$('#toc>ol>li').forEach(l => l.classList.toggle('auf', l === k));
  if (toc.scrollHeight > toc.clientHeight) { const r = a.getBoundingClientRect(), t = toc.getBoundingClientRect(); if (r.top < t.top + 20 || r.bottom > t.bottom - 20) toc.scrollTop += r.top - t.top - t.height / 3; }
}
addEventListener('scroll', () => { warte ||= requestAnimationFrame(stelle); }, { passive: true }); stelle();
/* Suche: alle Wörter müssen im Abschnitt vorkommen, Treffer in Überschriften und Befehlen zählen mehr */
const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), S = ziele.map(s => { const c = s.cloneNode(true); c.querySelectorAll('section').forEach(x => x.remove()); const h = c.querySelector('h2,h3'); const n = h.textContent.replace(/^\d+/, ''); h.remove(); const ui = norm([...c.querySelectorAll('.ui')].map(u => u.textContent).join(' ')), x = [...c.querySelectorAll('p,li,dt,dd,td,th,figcaption,code')].filter(e => !e.querySelector('p,li,dt,dd')).map(e => e.textContent.trim()).join(' · '); return { id: s.id, n, h: norm(n), ui, x, t: norm(x), ref: /^ref/.test(s.id), k: s.parentElement.closest('.kap')?.querySelector('h2').lastChild.textContent || '' }; });
const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
function suche() {
  const W = norm(such.value).split(/\s+/).filter(w => w.length > 1); document.body.classList.toggle('sucht', !!W.length); erg.hidden = !W.length; if (!W.length) return;
  const R = S.map(s => { if (!W.every(w => s.h.includes(w) || s.t.includes(w))) return null; return [W.reduce((a, w) => a + (s.h.includes(w) ? 20 : 0) + (s.ui.includes(w) ? 6 : 0) + Math.min(4, s.t.split(w).length - 1), 0) - (s.ref ? 9 : 0), s]; }).filter(Boolean).sort((a, b) => b[0] - a[0]).slice(0, 20);
  erg.innerHTML = R.length ? R.map(([, s]) => { const i = Math.max(0, s.t.indexOf(W[0])), a = Math.max(0, i - 50), q = s.x.slice(a, i + 110); return `<a href="#${s.id}"><b>${esc(s.n)}</b>${s.k ? `<small>${esc(s.k)}</small>` : ''}<span>${a ? '… ' : ''}${esc(q)} …</span></a>`; }).join('') : `<p>${esc(erg.dataset.leer)}</p>`; erg.scrollTop = 0;
}
such.oninput = suche; const zu = () => { such.value = ''; suche(); };
erg.onclick = e => { if (e.target.closest('a')) setTimeout(zu); };
such.onkeydown = e => { if (e.key === 'Enter') { const a = erg.querySelector('a'); if (a && !erg.hidden) { a.click(); such.blur(); } } };
addEventListener('keydown', e => { if (e.key === 'Escape') { zu(); klapp(false); } if (e.key === '/' && !/INPUT|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); such.focus(); } });
/* Bilder groß zeigen */
const gr = document.createElement('dialog'); gr.id = 'gross'; gr.innerHTML = '<img alt="">'; document.body.append(gr); gr.onclick = () => gr.close();
$('main').addEventListener('click', e => { const a = e.target.closest('figure a'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey || !gr.showModal) return; e.preventDefault(); const i = gr.firstChild, j = a.querySelector('img'); i.src = j.src; i.alt = j.alt; gr.showModal(); });
