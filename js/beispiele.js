'use strict';
/* Menü „Beispiele“: fertige Zeichnungen, Spiele, Töne und Plugins zum Ausprobieren. Die Dateien liegen in beispiele/, spiele/ und fertige-plugins/.
   Die Einzeldatei holt sie von der Webseite, oder aus window.BSPDATA = { Pfad: 'gz:' + base64 | 'data:…' }, wenn sie eingebaut sind */
const BSPG = [
  { k: 'spiele', n: 'Spiele', w: 'Die Zeichnung öffnet sich zusammen mit dem Fenster „Skript und Spiel“. Dort startest du das Spiel und änderst es.', o: 'spiele/', nach: 'spiel', L: [
    ['igels-beerengarten', 'Igels Beerengarten', 'Bring alle Beeren ins Nest und weich dem Fuchs aus.'],
    ['wal-bruno', 'Wal Bruno und die Blasen', 'Drei gleiche Blasen platzen, und die Fische sind frei.'],
    ['obstkran', 'Obstkran', 'Staple Obstkisten zu vollen Reihen.'],
    ['fuchs-und-igel', 'Fuchs und Igel', 'Ganz ohne eigenes Skript gebaut, nur mit Verhalten zum Anklicken.'],
    ['fuchs-faengt-muenzen', 'Fuchs fängt Münzen', 'Ein kurzes Skript, gut für den Anfang.'],
    ['fuchs-im-weiten-wald', 'Fuchs im weiten Wald', 'Die Kamera folgt dem Fuchs durch einen langen Wald.']] },
  { k: 'neu', n: 'Neue Funktionen', w: 'In jeder Zeichnung steht, was du anklicken kannst.', L: [
    ['knochen', 'Knochen und Gelenke', 'Eine Figur winkt und läuft, eine Schlange schlängelt sich.', 'film'],
    ['linienkunst', 'Foto als Linienkunst', 'Ein Katzenfoto in allen sieben Arten.'],
    ['pinsel', 'Lebendige Pinsel und Farbmischung', 'Alle sieben Pinsel, dazu freie Flächen zum Malen.'],
    ['foto-mit-tiefe', 'Foto mit Tiefe', 'Kamerafahrt durch ein Foto und drei neue Beleuchtungen.', 'film'],
    ['laser', 'Laser-Paket', 'Zwei Schachteln, Teile zum Verschachteln und ein Probestück.'],
    ['webseite', 'Interaktive Webseite', 'Ein kleines Café mit Schaltflächen und drei Seiten.'],
    ['kinderzeichnung', 'Kinderzeichnung tanzt', 'Gemalte Kinder tanzen zu Musik. Auf Seite 2 liegt ein Bild zum Ausprobieren.', 'film'],
    ['malen-nach-zahlen', 'Malen nach Zahlen', 'Eine Katze als Ausmalbild mit Farbliste, auf Seite 2 die Lösung.']] },
  { k: 'staunen', n: 'Basteln und Staunen', w: 'Zum Ausdrucken, Ausschneiden und Hinsehen. In jeder Zeichnung steht, wie es geht.', L: [
    ['lichtkasten', 'Lichtkasten', 'Ein Katzenfoto als fünf Papierlagen zum Ausschneiden.'],
    ['wunderscheibe', 'Wunderscheibe', 'Ein hüpfender Ball, der sich auf einer Papierscheibe bewegt.', 'film'],
    ['wachsende-formen', 'Wachsende Formen', 'Koralle, Giraffenfell in Buchstaben, Baum, Ranke und Rosette.'],
    ['magisches-auge', 'Magisches Auge', 'Zwei Musterbilder. Siehst du, was darin versteckt ist?'],
    ['brille', 'Bild für die 3D-Brille', 'Eine Katze, die aus dem Bild schaut, für die Brille in Rot und Türkis.'],
    ['spiegelzylinder', 'Spiegelzylinder', 'Auf dem Papier verzerrt, in der glänzenden Dose richtig.'],
    ['buchstabenbild', 'Bild aus Buchstaben', 'Ein Katzenbild, das nur aus einem kurzen Text besteht.']] },
  { k: 'film', n: 'Animation', w: 'Der Film läuft gleich los, mit der Eingabetaste hältst du ihn an. Bei Farben, Rauch und Wasser rechnet der Computer zuerst die Bilder.', nach: 'film', L: [
    ['kueste', 'Küste', 'Boote, Vögel, Sonne und Schrift bewegen sich. Gut für den Anfang.'],
    ['kamera-und-ton', 'Kamera und Ton', 'Die Kamera fährt mit, Buchstaben erscheinen einzeln, dazu läuft Musik.'],
    ['tempokurve', 'Tempokurve', 'Fünf Kugeln, gleicher Weg, verschiedenes Tempo.'],
    ['fliessende-farben', 'Fließende Farben', 'Farben fließen durch eine Schrift.'],
    ['rauch', 'Rauch', 'Rauch steigt von einer Kerze auf.'],
    ['wasser', 'Wasser', 'Wasser schwappt um eine Schrift.'],
    ['fluss', 'Fluss', 'Ein Bach strömt um Steine.']] },
  { k: 'muster', n: 'Muster, Gold und 3D', w: 'Klicke eine Form an und ändere sie.', L: [
    ['muster', 'Mustergenerator', 'Zehn Muster und eine gefüllte Schrift.'],
    ['looks', 'Gold, Eis und Feuer', 'Neun Wörter in neun Looks.'],
    ['koerper-3d', '3D-Körper', 'Sechs Körper. Ein Doppelklick öffnet den 3D-Raum.']] },
  { k: 'ton', n: 'Ton und Tabellen', w: 'Hier öffnet sich gleich das passende Fenster.', L: [
    ['tonstudio', 'Tonstudio', 'Fünf Musikstücke und zehn Geräusche zum Verändern.', 'ton'],
    ['serie-schild', 'Namensschilder', 'Aus einer Tabelle entstehen acht Schilder.', 'serie'],
    ['serie-ticket', 'Eintrittskarten', 'Jede Karte mit eigener Nummer und QR-Code.', 'serie'],
    ['serie-adresse', 'Adressetiketten', 'Fertig für Etikettenbögen.', 'serie']] },
  { k: 'plugins', n: 'Plugins', w: 'Vor dem Laden siehst du, was das Plugin kann und darf. Danach bleibt es geladen, bis du es entfernst.', o: 'fertige-plugins/', nach: 'plugin', L: [
    ['pinsel', 'Pinsel-Plugin', 'Ranke, Fell und Gras, Seil und Kette, Lichterkette, Geschenkband, Tannenwald.'],
    ['effekte', 'Effekte-Plugin', 'Puzzle, Scherben, Facetten, Kreise und Wellenlinien.'],
    ['filter', 'Filter-Plugin', 'Kleiner Planet, Miniatur, Lichtstrahlen, Nebel, Buntglas, Spiegelung, Regentropfen.'],
    ['ki-gratisnetz', 'KI im Gratis-Netz', 'Versuchsfassung. Freiwillige rechnen die Bilder, das dauert oft lange.'],
    ['ki-eigener-computer', 'KI auf dem eigenen Computer', 'Versuchsfassung. Braucht ein Bildprogramm wie Stable Diffusion auf deinem Gerät.']] }
];
const bspFern = () => window.LIBTEXT || location.protocol === 'file:' ? ANG.webseite : '';
const bspBild = (g, k) => { const p = (g.k === 'spiele' ? 'spiele/' : 'beispiele/' + (g.k === 'plugins' ? 'plugin-' : '')) + k + '.jpg'; return window.BSPDATA?.[p] || bspFern() + p; };
async function bspHol(p) {
  const e = window.BSPDATA?.[p]; if (e) { const u = Uint8Array.from(atob(e.slice(3)), c => c.charCodeAt(0)); return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text(); }
  const r = await fetch(bspFern() + p); if (!r.ok) throw new Error(p + ' ' + r.status); return r.text();
}
let bspLauf = false;
/* g Gruppe aus BSPG, e Eintrag daraus */
async function bspAuf(g, e) {
  if (bspLauf) return; const [k, , , art] = e, nach = art || g.nach; if (nach === 'serie') return seBeispiel(k.slice(6)); bspLauf = true; let t;
  const w = setTimeout(() => toast('Das Beispiel wird geladen …'), 250);
  try { t = await bspHol(nach === 'plugin' ? g.o + k + '.yugoplugin.js' : (g.o || 'beispiele/') + k + (nach === 'ton' ? '.json' : '.yugoart.json')); } catch (x) { console.warn(x); return toast('Das Beispiel ließ sich nicht laden. Die Beispiele liegen auf der Webseite von YugoArt, dafür braucht es Internet.'); } finally { clearTimeout(w); bspLauf = false; }
  if (nach === 'plugin') return plLoad(new File([t], k + '.yugoplugin.js', { type: 'text/javascript' })).catch(plFail);
  const j = JSON.parse(t); if (nach === 'ton') return tzAsk({ json: j }); if (j.app !== 'freihand' || !j.doc?.layers) throw new Error('Inhalt');
  anStop(true); loadDoc(j); if (ANM.open !== (nach === 'film')) anToggle(nach === 'film'); fit(page()); if (nach === 'spiel') return skAsk(); if (nach === 'film') return anPlay(0); toast('Beispiel geöffnet. Deine anderen Zeichnungen bleiben in ihren Reitern.');
}
const bspSpiele = () => void window.open(bspFern() + 'spiele/', '_blank', 'noopener');
/* Übersicht mit Bildern */
let bspTab = 'spiele';
function bspAsk(tab = bspTab) {
  form('Beispiele', [], 'Schließen'); dlg.querySelector('[data-x]').remove(); dlg.querySelector('h2').insertAdjacentHTML('afterend', `<div id="bsp"><div class="bspt" role="tablist">${BSPG.map(g => `<button type="button" role="tab" data-bt="${g.k}">${g.n}</button>`).join('')}</div><p class="note" id="bsp_w"></p><div id="bsp_l"></div></div>`);
  const show = k => {
    const g = BSPG.find(g => g.k === k) || BSPG[0]; bspTab = g.k; for (const b of $$('#bsp [data-bt]')) { b.classList.toggle('on', b.dataset.bt === g.k); b.setAttribute('aria-selected', b.dataset.bt === g.k); } $('#bsp_w').textContent = g.w;
    $('#bsp_l').innerHTML = g.L.map(([k, n, t], i) => `<div class="bspk"><button type="button" class="bspb" data-bo="${i}" tabindex="-1" aria-hidden="true"><img src="${esc(bspBild(g, k))}" alt="" width="480" height="270"></button><b>${n}</b><p>${t}</p><div class="bt"><button type="button" class="pri" data-bo="${i}" aria-label="${n}: ${g.nach === 'plugin' ? 'Laden' : 'Öffnen'}">${g.nach === 'plugin' ? plOf('yugoart.' + k) ? 'Neu laden' : 'Laden' : 'Öffnen'}</button>${g.k === 'spiele' ? `<a href="${esc(bspFern() + 'spiele/' + k)}.html" target="_blank" rel="noopener">Im Browser spielen</a>` : ''}</div></div>`).join('') + (g.nach === 'plugin' ? '<div class="bt bspv"><button type="button" data-bv>Plugins verwalten …</button></div>' : ''); $('#bsp_l').scrollTop = 0;
    for (const m of $$('#bsp_l img')) m.onerror = () => { m.style.visibility = 'hidden'; };
  };
  $('#bsp').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.bt) return show(b.dataset.bt); dlgDone?.(null); if ('bv' in b.dataset) return void plManage(); const g = BSPG.find(g => g.k === bspTab); void bspAuf(g, g.L[b.dataset.bo]).catch(fail); };
  $('#bsp .bspt').onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = BSPG.findIndex(g => g.k === bspTab), n = BSPG[(i + d + BSPG.length) % BSPG.length].k; show(n); $(`#bsp [data-bt=${n}]`).focus(); };
  show(tab);
}
const BSPMENU = [['Alle Beispiele mit Bildern …', '', () => bspAsk()], ['Anleitung mit Beispielen …', '', () => openManual()], '-', ...BSPG.flatMap(g => [{ h: g.n, g: 1 }, ...g.L.map(e => [e[1], '', () => void bspAuf(g, e).catch(fail)]), ...(g.k === 'spiele' ? [{ strich: 1 }, ['Alle Spiele im Browser spielen …', '', bspSpiele]] : g.k === 'plugins' ? [{ strich: 1 }, ['Plugins verwalten …', '', () => void plManage()]] : []), { ende: 1 }])];
