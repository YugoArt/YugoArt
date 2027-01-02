/* Baut die Anleitung: eine Seite je Sprache aus quelle/<sprache>.txt.
   node quelle/bauen.js [Adresse des Programms]   (braucht Playwright; das Programm muss über einen Webserver laufen)
   {Menü › Befehl} im Text ist immer der deutsche Name aus dem Programm. Die Übersetzung holt das Skript aus dem Programm selbst, so stimmen Anleitung und Oberfläche überein. */
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const Q = __dirname, Z = path.dirname(Q), URLP = process.argv[2] || 'http://localhost:8123/', LANGS = ['de', 'en', 'fr', 'it', 'sr', 'sc'];
const NAMEN = { de: 'Deutsch', en: 'English', fr: 'Français', it: 'Italiano', sr: 'Srpskohrvatski (latinica)', sc: 'Српскохрватски (ћирилица)' }, HL = { de: 'de', en: 'en', fr: 'fr', it: 'it', sr: 'sr-Latn', sc: 'sr-Cyrl' };
const W = JSON.parse(fs.readFileSync(Q + '/woerter.json')), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CODE = { de: `const fuchs = figur('Fuchs');

jedesBild(() => {
  if (taste('rechts')) { fuchs.x += 4; fuchs.gespiegelt = false; }
  if (taste('links'))  { fuchs.x -= 4; fuchs.gespiegelt = true; }
  fuchs.bleibImBild();
});

beiTaste('leer', () => fuchs.springe(120, 0.7));`, en: `const fox = sprite('Fuchs');

onFrame(() => {
  if (key('right')) { fox.x += 4; fox.flipped = false; }
  if (key('left'))  { fox.x -= 4; fox.flipped = true; }
  fox.keepOnStage();
});

onKey('space', () => fox.jump(120, 0.7));` };
function lies(f) {
  const K = []; let titel = '', unter = '', k = null, s = null; for (const z of fs.readFileSync(f, 'utf8').split('\n')) {
    let m; const roh = z.trim(); if (!roh) continue; const put = b => { const L = (s || k).b, l = L[L.length - 1]; if (l && l.t === b.t && b.z && l.t !== 'bsp') l.z.push(...b.z); else L.push(b); };
    if ((m = /^= (.*)/.exec(roh))) titel = m[1]; else if ((m = /^== (.*)/.exec(roh))) unter = m[1];
    else if ((m = /^# (\S+) \| (.*)/.exec(roh))) { s = null; K.push(k = { id: m[1], n: m[2], b: [], s: [] }); } else if ((m = /^## (\S+) \| (.*)/.exec(roh))) k.s.push(s = { id: m[1], n: m[2], b: [] });
    else if ((m = /^!(\S+) ?(.*)/.exec(roh))) { const [a, c] = m[2].split(' | '); put(m[1] === 'bild' ? { t: 'bild', n: a, c } : m[1] === 'bsp' ? { t: 'bsp', k: a } : { t: m[1], x: m[2] }); }
    else if ((m = /^\d+\. (.*)/.exec(roh))) put({ t: 'ol', z: [m[1]] }); else if ((m = /^- (.*?) :: (.*)/.exec(roh))) put({ t: 'dl', z: [[m[1], m[2]]] }); else if (/^\| /.test(roh)) put({ t: 'tab', z: [roh.slice(2).split(' | ')] }); else put({ t: 'p', x: roh });
  } return { titel, unter, K };
}
const bau = L => L.K.map(k => [k.id, ...[k, ...k.s].map(s => [s.id, ...s.b.map(b => b.t + (b.n || b.k || (b.t === 'auto' || b.t === 'code' ? b.x : '') || (b.z ? b.z.length : '')))].join(' '))].join('\n')).join('\n'), tokens = f => (fs.readFileSync(f, 'utf8').match(/\{[^{}]+\}|\[\[[^\]]+\]\]/g) || []).sort();
(async () => {
  const br = await chromium.launch(), D = lies(Q + '/de.txt'), dt = tokens(Q + '/de.txt'); let bad = 0; const warn = (...a) => { bad++; console.log('!!', ...a); };
  for (const g of LANGS) {
    const src = g === 'sc' ? 'sr' : g, f = Q + '/' + src + '.txt'; if (!fs.existsSync(f)) { console.log('fehlt noch:', src); continue; } const A = lies(f);
    if (bau(A) !== bau(D)) { const a = bau(A).split('\n'), d = bau(D).split('\n'); d.forEach((x, i) => { if (x !== a[i]) warn(g, 'Aufbau:', x, '<>', a[i]); }); }
    if (g !== 'de') { const t = tokens(f).slice(), d = dt.slice(); for (const x of d) { const i = t.indexOf(x); if (i < 0) warn(g, 'Befehl fehlt:', x); else t.splice(i, 1); } if (t.length) warn(g, 'zu viel:', t.join(' ')); }
    const p = await (await br.newContext()).newPage(); await p.addInitScript(l => localStorage.setItem('freihand-sprache', l), g); await p.goto(URLP); await p.waitForFunction('typeof MENUS === "object" && typeof BSPG === "object"'); await p.waitForTimeout(800);
    /* alles, was aus dem Programm kommt, mit fertiger Übersetzung */
    const P = await p.evaluate(() => {
      const M = {}; for (const [k, L] of Object.entries(MENUS)) { let u = null; M[k] = []; for (const m of L) { if (m === sep || m === '-' || m.strich) continue; if (m.ende) { u = null; continue; } if (m.h) { u = m.h; continue; } if (Array.isArray(m) && !m.plg) M[k].push([u, m[0], m[1] || '']); } }
      return { M, T: Object.entries(T).filter(([k]) => k !== 'plug').map(([k, t]) => [k, t.n, t.key || '', t.tip || '']), B: BSPG.map(g => ({ k: g.k, L: g.L })), S: SKBEF };
    });
    P.T.find(t => t[0] === 'knochen')[3] = 'An einem Gelenk ziehen, die Knochen davor folgen. Umschalt + Klick auf ein Gelenk hält es fest. Mit offener Zeitleiste entsteht zu jeder Zeit ein Schlüsselbild.';
    const alle = new Set(); const nimm = o => { if (typeof o === 'string') alle.add(o); else if (o && typeof o === 'object') Object.values(o).forEach(nimm); }; nimm(P); Object.keys(P.M).forEach(nimm); for (const t of dt) if (t[0] === '{') t.slice(1, -1).split(' › ').forEach(nimm);
    const U = new Map(Object.entries(await p.evaluate(L => Object.fromEntries(L.map(s => [s, spT(s)])), [...alle]))), tr = s => U.get(s) ?? s;
    /* Kyrillisch entsteht aus der lateinischen Fassung, Namen und Dateiendungen bleiben lateinisch */
    let cyr = new Map(); if (g === 'sc') { const X = new Set(); const sam = s => s.split(/(\{[^{}]+\}|\[\[[^\]]+\]\])/).forEach((q, i) => { if (!(i & 1)) X.add(q); }); for (const z of fs.readFileSync(f, 'utf8').split('\n')) X.add(z); [A.titel, A.unter].forEach(sam); for (const k of A.K) for (const s of [k, ...k.s]) { sam(s.n); for (const b of s.b) { if (b.x) sam(b.x); if (b.c) sam(b.c); if (b.z) b.z.flat().forEach(sam); } } Object.values(W.sr).forEach(sam); cyr = new Map(await p.evaluate(L => L.map(s => [s, spCyr(s)]), [...X])); }
    const c = s => g === 'sc' ? cyr.get(s) ?? s : s; await p.context().close();
    const w = Object.fromEntries(Object.entries(W[src]).map(([k, v]) => [k, c(v)]));
    const titel = Object.fromEntries(A.K.flatMap(k => [[k.id, k.n], ...k.s.map(s => [s.id, s.n])])), ort = new Map();
    /* Menüpfade prüfen und schreiben. Der gemeinsame Anfang steht in einer Zeile nur einmal */
    const weg = t => { const T = t.split(' › '), m = P.M[T[0]]; if (T.length > 1) { if (!m) warn('kein Menü', t); else if (!m.some(([u, n]) => T.length === 2 ? n === T[1] || u === T[1] : u === T[1] && n === T[2])) warn('kein Befehl', t); } return T; };
    const inl = (x, id, kurz) => { let vor = ''; return x.split(/(\{[^{}]+\}|\[\[[^\]]+\]\])/).map((q, i) => { if (!(i & 1)) { if (/[^\s,.]/.test(q) && !/^(, | und | and | et | e | i )$/.test(q)) vor = ''; return esc(c(q)); } if (q[0] === '[') { const k = q.slice(2, -2); if (!titel[k]) warn('kein Ziel', k); return `<a href="#${k}">${esc(c(titel[k]))}</a>`; } const T = weg(q.slice(1, -1)), a = T.slice(0, -1).join(' › '), n = tr(T[T.length - 1]); if (T.length > 1 && id && !ort.has(T.join(' › '))) ort.set(T.join(' › '), id); const h = `<b class="ui">${a && a !== vor ? `<i>${esc(T.slice(0, -1).map(tr).join(' › '))} ›</i> ` : ''}${esc(n)}</b>`; if (a) vor = a; return h; }).join(''); };
    const EX = {}; for (const b of P.B) for (const e of b.L) EX[(b.k === 'plugins' ? 'plugin-' : '') + e[0]] = [b.k, ...e];
    const block = (b, id) => {
      if (b.t === 'p') return `<p>${inl(b.x, id)}</p>`; if (b.t === 'ol') return `<ol>${b.z.map(z => `<li>${inl(z, id)}</li>`).join('')}</ol>`;
      if (b.t === 'dl') return `<dl>${b.z.map(([a, d]) => `<div><dt>${inl(a, id)}</dt><dd>${inl(d, id)}</dd></div>`).join('')}</dl>`;
      if (b.t === 'tab') return `<div class="tw"><table><thead><tr>${b.z[0].map(h => `<th scope="col">${inl(h, id)}</th>`).join('')}</tr></thead><tbody>${b.z.slice(1).map(r => `<tr>${r.map((q, i) => i ? `<td>${inl(q, id)}</td>` : `<th scope="row">${inl(q, id)}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      if (b.t === 'tipp') return `<p class="tipp"><b>${esc(w.tipp)}</b> ${inl(b.x, id)}</p>`; if (b.t === 'code') return `<pre><code>${esc(g === 'de' ? CODE.de : CODE.en.replace('Fuchs', { en: 'Fox', fr: 'Renard', it: 'Volpe', sr: 'Lisica', sc: 'Лисица' }[g]))}</code></pre>`;
      if (b.t === 'bild') { const r = `bilder/${g}/${b.n}.webp`, fd = `${Z}/${r}`; if (!fs.existsSync(fd)) { warn('Bild fehlt', r); return ''; } const d = fs.readFileSync(fd), W = d.readUInt16LE(26) & 16383, H = d.readUInt16LE(28) & 16383; return `<figure${W < 900 ? ` class="sm" style="--w:${Math.round(W / 1.5)}px"` : ''}><a href="${r}" title="${esc(w.gross)}"><img src="${r}" alt="${esc(inl(b.c).replace(/<[^>]+>/g, ''))}" width="${W}" height="${H}" loading="lazy"></a><figcaption>${inl(b.c, id)}</figcaption></figure>`; }
      if (b.t === 'bsp') { const e = EX[b.k]; if (!e) { warn('kein Beispiel', b.k); return ''; } const sp = e[0] === 'spiele', pic = sp ? `../spiele/${b.k}.jpg` : `../beispiele/${b.k}.jpg`; return `<div class="bsp"><img src="${pic}" alt="" width="480" height="270" loading="lazy"><div><small>${esc(w.beispiel)}</small><b>${esc(tr(e[2]))}</b><p>${esc(tr(e[3]))}</p><p class="kn"><a class="los" href="../?beispiel=${b.k}&amp;sprache=${g}" aria-label="${esc(tr(e[2]) + ': ' + w.oeffnen)}">${esc(w.oeffnen)}</a>${sp ? `<a href="../spiele/${b.k}.html" aria-label="${esc(tr(e[2]) + ': ' + w.spielen)}">${esc(w.spielen)}</a>` : ''}</p></div></div>`; }
      if (b.t === 'auto') return AUTO[b.x](); warn('Zeile', JSON.stringify(b)); return '';
    };
    /* Befehle, die der Text nicht einzeln nennt, und wo sie hingehören */
    const AUCH = { '3D › Einsetzen': 'koerper', Formen: 'grundformen', Bearbeiten: 'erste', 'Neon …': 'kreativ', 'Gold, Eis, Feuer und mehr …': 'gold', 'Fließende Farben …': 'fliessen', 'Palette „Formate“': 'textrahmen', 'Palette „Pinsel“': 'stifte', 'Palette „Malen“': 'malmittel', 'Palette „Korrekturen“': 'korrekturen', 'Palette „Aktionen“': 'aktionen', 'Palette „Protokoll“': 'aktionen', Fenster: 'ebenen', Beispiele: 'beispiele', 'Anleitung mit Beispielen …': 'start' };
    const AUTO = {
      werkzeuge: () => `<dl class="ref">${P.T.filter(([k]) => !/^d3_(?!box|sweep|turn)/.test(k)).map(([, n, key, tip]) => `<div><dt><b class="ui">${esc(tr(n))}</b>${key ? ` <kbd>${key}</kbd>` : ''}</dt><dd>${esc(tr(tip))}</dd></div>`).join('')}</dl>`,
      befehle: () => Object.entries(P.M).map(([m, L]) => { let u = null, h = `<h4>${esc(tr(m))}</h4><ul class="bef">`; for (const [s, n, key] of L) { if (m === 'Fenster' && !/^Palette|Dokument$/.test(n)) continue; if (s !== u) { h += u ? '</ul></li>' : ''; h += s ? `<li class="u"><span>${esc(tr(s))}</span><ul>` : ''; u = s; } const pf = [m, s, n].filter(Boolean).join(' › '), o = ort.get(pf) || ort.get(m + ' › ' + n) || [...ort].find(([k]) => k.endsWith(' › ' + n))?.[1] || AUCH[m + ' › ' + s] || AUCH[n] || AUCH[m]; if (!o && g === 'de' && m !== 'Beispiele') OHNE.push(pf); h += `<li>${o ? `<a href="#${o}">${esc(tr(n))}</a>` : esc(tr(n))}${key ? ` <kbd>${esc(tast(key))}</kbd>` : ''}</li>`; } return h + (u ? '</ul></li>' : '') + '</ul>'; }).join(''),
      tasten: () => `<div class="tas">${[...P.T.filter(t => t[2]).map(t => [t[1], t[2]]), ...Object.values(P.M).flat().filter(m => m[2]).map(m => [m[1], m[2]])].filter((x, i, L) => L.findIndex(y => y[0] === x[0] && y[1] === x[1]) === i).map(([n, k]) => `<div><kbd>${esc(tast(k))}</kbd> ${esc(tr(n))}</div>`).join('')}</div>`,
      spiel: () => P.S.map(([n, L]) => `<h4>${esc(tr(n))}</h4><dl class="ref code">${L.map(([d, e, t]) => `<div><dt><code>${esc(g === 'de' ? d : e)}</code></dt><dd>${esc(tr(t))}</dd></div>`).join('')}</dl>`).join('')
    };
    const TA = { en: { Strg: 'Ctrl', Entf: 'Del', Eingabe: 'Enter', Doppelklick: 'Double-click' }, fr: { Strg: 'Ctrl', Entf: 'Suppr', Eingabe: 'Entrée', Doppelklick: 'Double-clic' }, it: { Strg: 'Ctrl', Entf: 'Canc', Eingabe: 'Invio', Doppelklick: 'Doppio clic' }, sr: { Strg: 'Ctrl', Entf: 'Del', Eingabe: 'Enter', Doppelklick: 'Dvoklik' } }, tast = k => { const o = k.split(' ').map(x => TA[src]?.[x] || x).join(' + '); return g === 'sc' && /Dvoklik/.test(o) ? 'Двоклик' : o; }, OHNE = [];
    const teile = A.K.map((k, i) => `<section class="kap" id="${k.id}"><h2><span>${i + 1}</span>${esc(c(k.n))}</h2>${k.b.map(b => block(b, k.id)).join('\n')}${k.s.map(s => `<section id="${s.id}"><h3><a href="#${s.id}">${esc(c(s.n))}</a></h3>${s.b.map(b => block(b, s.id)).join('\n')}</section>`).join('\n')}</section>`).join('\n');
    const toc = A.K.map((k, i) => `<li><a href="#${k.id}"><span>${i + 1}</span>${esc(c(k.n))}</a><ol>${k.s.map(s => `<li><a href="#${s.id}">${esc(c(s.n))}</a></li>`).join('')}</ol></li>`).join('');
    const H = `<!DOCTYPE html>
<html lang="${HL[g]}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(c(A.titel))} · YugoArt</title>
<meta name="description" content="${esc(c(A.unter))}">
${LANGS.map(l => `<link rel="alternate" hreflang="${HL[l]}" href="${l}.html">`).join('\n')}
<link rel="stylesheet" href="anleitung.css">
</head>
<body>
<header>
<a class="marke" href="../?sprache=${g}" title="${esc(w.programm)}">YugoArt</a>
<button id="auf" type="button" aria-expanded="false" aria-controls="toc">${esc(w.inhalt)}</button>
<input id="such" type="search" placeholder="${esc(w.suche)}" aria-label="${esc(w.suche)}" autocomplete="off">
<select id="spr" aria-label="${esc(w.sprache)}">${LANGS.map(l => `<option value="${l}"${l === g ? ' selected' : ''}>${NAMEN[l]}</option>`).join('')}</select>
<a class="los" href="../?sprache=${g}">${esc(w.programm)}</a>
</header>
<nav id="toc" aria-label="${esc(w.inhalt)}"><ol>${toc}</ol></nav>
<div id="erg" role="status" data-leer="${esc(w.keine)}" hidden></div>
<main>
<div class="kopf"><h1>${esc(c(A.titel))}</h1><p>${esc(c(A.unter))}</p><button type="button" id="druck">${esc(w.drucken)}</button></div>
${teile}
</main>
<script src="anleitung.js"></script>
</body>
</html>
`;
    fs.writeFileSync(`${Z}/${g}.html`, H); const un = [...alle].filter(s => g !== 'de' && tr(s) === s && /[äöüß]|\b(der|die|und|mit)\b/.test(s)); console.log(g, (H.length / 1024 | 0) + ' KB', 'Wörter', H.replace(/<[^>]+>/g, ' ').split(/\s+/).length, un.length ? 'unübersetzt: ' + un.join(' | ') : ''); if (OHNE.length) console.log('nicht erklärt (' + OHNE.length + '):', OHNE.join(' | '));
  }
  await br.close(); console.log(bad ? bad + ' Hinweise' : 'alles in Ordnung');
})();
