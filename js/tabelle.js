'use strict';
/* Tabellen lesen: CSV, TSV, aus Excel Eingefügtes, Excel (.xlsx) und OpenDocument (.ods).
   Ergebnis ist immer eine Liste von Blättern { name, rows }, rows sind Zeilen aus Texten, so formatiert wie in der Tabelle zu sehen. */
const TBX = /\.(xlsx|xlsm|xltx|ods|csv|tsv|tab|xls|numbers)$/i;
function tbCsv(s) {
  s = s.replace(/^\ufeff/, ''); let sep = ''; { const m = /^sep=(.)\r?\n/i.exec(s); if (m) { sep = m[1]; s = s.slice(m[0].length); } }
  if (!sep) { /* Trennzeichen: das, was außerhalb von Anführungszeichen in den ersten Zeilen am regelmäßigsten vorkommt */
    let best = 0; for (const c of ['\t', ';', ',', '|']) { const N = []; let n = 0, q = false; for (let i = 0; i < s.length && N.length < 12; i++) { const h = s[i]; if (h === '"') q = !q; else if (!q && h === c) n++; else if (!q && h === '\n') { N.push(n); n = 0; } } if (n || !N.length) N.push(n); const f = N[0], v = f ? f * (N.filter(x => x === f).length / N.length + .1) + (c === '\t' ? 100 : 0) : 0; if (v > best) { best = v; sep = c; } } }
  const R = []; let r = [], c = '', q = false, i = 0; const end = () => { r.push(c); c = ''; };
  for (; i < s.length; i++) { const h = s[i]; if (q) { if (h === '"') { if (s[i + 1] === '"') { c += '"'; i++; } else q = false; } else if (h !== '\r') c += h; } else if (h === '"' && !c) q = true; else if (sep && h === sep) end(); else if (h === '\n' || h === '\r') { if (h === '\r' && s[i + 1] === '\n') i++; end(); R.push(r); r = []; } else c += h; }
  if (c || r.length) { end(); R.push(r); } return R;
}
function tbText(u) { if (u[0] === 255 && u[1] === 254) return new TextDecoder('utf-16le').decode(u); if (u[0] === 254 && u[1] === 255) return new TextDecoder('utf-16be').decode(u); try { return new TextDecoder('utf-8', { fatal: true }).decode(u); } catch { return new TextDecoder('windows-1252').decode(u); } }
/* ZIP über das Inhaltsverzeichnis am Ende lesen */
function tbZip(u) {
  const v = new DataView(u.buffer, u.byteOffset, u.byteLength), bad = () => new Error('Die Datei ist beschädigt oder keine Tabelle'); let e = u.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw bad();
  const F = new Map(); let p = v.getUint32(e + 16, true); for (let i = v.getUint16(e + 10, true); i > 0; i--) { if (p + 46 > u.length || v.getUint32(p, true) !== 0x02014b50) throw bad(); const a = v.getUint16(p + 28, true); F.set(new TextDecoder().decode(u.subarray(p + 46, p + 46 + a)), { k: v.getUint16(p + 10, true), n: v.getUint32(p + 20, true), z: v.getUint32(p + 24, true), o: v.getUint32(p + 42, true) }); p += 46 + a + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); }
  return n => { const f = F.get(n); if (!f) return null; if (f.z > 4e8) throw new Error('Die Tabelle ist zu groß'); const s = f.o + 30 + v.getUint16(f.o + 26, true) + v.getUint16(f.o + 28, true), d = u.subarray(s, s + f.n), r = f.k ? pako.inflateRaw(d) : d; if (!r) throw bad(); return new DOMParser().parseFromString(new TextDecoder().decode(r), 'application/xml'); };
}
const tbN = (n, t) => n ? [...n.getElementsByTagNameNS('*', t)] : [];
/* Zahlen und Daten schreiben, wie es das Zellenformat vorgibt */
const tbLoc = () => { const k = spLoc().slice(0, 2); return (navigator.languages || []).find(l => l.toLowerCase().startsWith(k)) || spLoc(); };
const TBF = { 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 14: '*d', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM', 20: 'h:mm', 21: 'h:mm:ss', 22: '*dt', 37: '#,##0', 38: '#,##0', 39: '#,##0.00', 40: '#,##0.00', 41: '#,##0', 42: '#,##0', 43: '#,##0.00', 44: '#,##0.00', 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss' };
function tbNum(x, code, d1904) {
  const loc = tbLoc(), gen = () => Number(x.toPrecision(15)).toLocaleString(loc, { useGrouping: false, maximumFractionDigits: 12 }); if (!code || /^(general|standard|@)$/i.test(code)) return gen();
  const dt = () => new Date(Math.round(((d1904 ? x + 1462 : x < 60 ? x + 1 : x) - 25569) * 86400) * 1000), P0 = (n, k) => String(n).padStart(k, '0'); if (code === '*d') return dt().toLocaleDateString(loc, { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' }); if (code === '*dt') return dt().toLocaleString(loc, { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const S1 = code.split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/); let s = S1[0], neg = false; if (x < 0 && S1[1]) { s = S1[1]; x = -x; } else if (x === 0 && S1[2]) s = S1[2]; else if (x < 0) { neg = true; }
  /* Zerlegen: feste Texte und Formatzeichen */
  const T1 = []; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '"') { const e = s.indexOf('"', i + 1); T1.push({ l: s.slice(i + 1, e < 0 ? s.length : e) }); i = e < 0 ? s.length : e; } else if (c === '\\') T1.push({ l: s[++i] || '' }); else if (c === '_') { i++; T1.push({ l: ' ' }); } else if (c === '*') i++; else if (c === '[') { const e = s.indexOf(']', i), b = s.slice(i + 1, e); if (b[0] === '$') T1.push({ l: b.slice(1).split('-')[0] }); else if (/^(h+|m+|s+)$/i.test(b)) T1.push({ f: b.toLowerCase(), el: 1 }); i = e < 0 ? s.length : e; } else if (/[a-z]/i.test(c)) { const am = /^(AM\/PM|A\/P)/i.exec(s.slice(i)); if (am) { T1.push({ f: 'ap' }); i += am[0].length - 1; } else { let e = i; while (s[e + 1]?.toLowerCase() === c.toLowerCase()) e++; T1.push({ f: s.slice(i, e + 1).toLowerCase() }); i = e; } } else T1.push({ c }); }
  const lit = t => t.l ?? t.c ?? '';
  if (T1.some(t => t.f && /^([dhs]+|y+|m+|ap)$/.test(t.f))) {
    if (neg) return gen(); const D0 = dt(), ap1 = T1.some(t => t.f === 'ap'), name = o => D0.toLocaleDateString(loc, { timeZone: 'UTC', ...o }), F0 = T1.filter(t => t.f); return T1.map(t => { if (!t.f) return lit(t); const k = t.f, i = F0.indexOf(t), h = D0.getUTCHours(); if (t.el) return P0(Math.floor(x * { h: 24, m: 1440, s: 86400 }[k[0]] + 1e-6), k.length); if (k === 'ap') return h < 12 ? 'AM' : 'PM'; if (k[0] === 'y') return k.length > 2 ? D0.getUTCFullYear() : P0(D0.getUTCFullYear() % 100, 2); if (k[0] === 'd') return k.length > 2 ? name({ weekday: k.length === 3 ? 'short' : 'long' }) : P0(D0.getUTCDate(), k.length); if (k[0] === 'h') return P0(ap1 ? h % 12 || 12 : h, k.length); if (k[0] === 's') return P0(D0.getUTCSeconds(), k.length);
      if (k[0] === 'm') { if (k.length < 3 && (F0[i - 1]?.f[0] === 'h' || F0[i + 1]?.f[0] === 's')) return P0(D0.getUTCMinutes(), k.length); return k.length > 2 ? name({ month: k.length === 3 ? 'short' : 'long' }) : P0(D0.getUTCMonth() + 1, k.length); } return ''; }).join('').trim();
  }
  const dg = t => t.c && /[0#?.,]/.test(t.c), a = T1.findIndex(t => t.c && /[0#?]/.test(t.c)); let b = T1.length - 1; while (b >= 0 && !(T1[b].c && /[0#?]/.test(T1[b].c))) b--; if (a < 0) return T1.map(lit).join('').trim(); const mid = T1.slice(a, b + 1); if (T1.some(t => t.f || t.c === '/')) return gen();
  const m = mid.filter(dg).map(t => t.c).join(''), [I, F2 = ''] = m.split('.'), pc = T1.some(t => t.c === '%'), mix1 = mid.some(t => !dg(t)); if (pc) x *= 100;
  if (mix1) { /* etwa Telefon- oder Kontonummern: Ziffern von hinten in die Vorlage */ const z = [...String(Math.round(Math.abs(x)))]; let o = ''; for (let i = b; i >= a; i--) { const t = T1[i]; if (t.c && /[0#?]/.test(t.c)) o = (z.pop() ?? (t.c === '0' ? '0' : '')) + o; else o = lit(t) + o; } return (T1.slice(0, a).map(lit).join('') + (neg ? '-' : '') + z.join('') + o + T1.slice(b + 1).map(lit).join('')).trim(); }
  const n = Math.abs(x).toLocaleString(loc, { useGrouping: I.includes(','), minimumIntegerDigits: Math.max(1, Math.min(21, (I.match(/0/g) || []).length)), minimumFractionDigits: (F2.match(/0/g) || []).length, maximumFractionDigits: Math.min(20, F2.replace(/,/g, '').length) }); return (T1.slice(0, a).map(lit).join('') + (neg ? '-' : '') + n + T1.slice(b + 1).map(lit).join('')).trim();
}
function tbXlsx(u) {
  const Z = tbZip(u), wb = Z('xl/workbook.xml'); if (!wb) throw new Error('Die Datei ist beschädigt oder keine Tabelle'); const rel = new Map(tbN(Z('xl/_rels/workbook.xml.rels'), 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')])), tx = n => tbN(n, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join(''), SS = tbN(Z('xl/sharedStrings.xml'), 'si').map(tx), st = Z('xl/styles.xml'), nf = { ...TBF }; for (const n of tbN(st, 'numFmt')) nf[n.getAttribute('numFmtId')] = n.getAttribute('formatCode');
  const XF = tbN(tbN(st, 'cellXfs')[0], 'xf').map(x => nf[x.getAttribute('numFmtId')] || ''), d4 = /^(1|true)$/.test(tbN(wb, 'workbookPr')[0]?.getAttribute('date1904') || '');
  return tbN(wb, 'sheet').map(s => {
    const t = rel.get(s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || s.getAttribute('r:id')) || '', X = Z(t[0] === '/' ? t.slice(1) : 'xl/' + t.replace(/^\.\//, '')), rows = []; if (!X || !tbN(X, 'sheetData').length) return null;
    for (const r of tbN(X, 'row')) { const y = (+r.getAttribute('r') || rows.length + 1) - 1; if (y > 60000) break; while (rows.length < y) rows.push([]); const L = []; for (const c of r.children) { if (c.localName !== 'c') continue; const m = /^[A-Z]+/.exec(c.getAttribute('r') || ''), x = m ? [...m[0]].reduce((a, h) => a * 26 + h.charCodeAt(0) - 64, 0) - 1 : L.length; if (x > 400) break; const ty = c.getAttribute('t') || 'n', v = tbN(c, 'v')[0]?.textContent; let o = ''; if (ty === 's') o = SS[+v] ?? ''; else if (ty === 'inlineStr') o = tx(c); else if (ty === 'b') o = v === '1' ? spT('Ja') : spT('Nein'); else if (ty === 'str' || ty === 'e') o = ty === 'e' ? '' : v ?? ''; else if (ty === 'd') { const d = new Date(v); o = isNaN(d) ? v : d.toLocaleDateString(tbLoc(), { day: '2-digit', month: '2-digit', year: 'numeric' }); } else if (v !== undefined && v !== '') o = isFinite(+v) ? tbNum(+v, XF[+c.getAttribute('s') || 0], d4) : v; while (L.length < x) L.push(''); L[x] = o; } rows[y] = L; }
    return { name: s.getAttribute('name') || '', rows };
  }).filter(Boolean);
}
function tbOds(u) {
  const X = tbZip(u)('content.xml'); if (!X) throw new Error('Die Datei ist beschädigt oder keine Tabelle'); const at = (n, k) => { for (const a of n.attributes) if (a.localName === k) return a.value; return ''; };
  const tx = n => { let s = ''; for (const c of n.childNodes) s += c.nodeType === 3 ? c.data : c.localName === 's' ? ' '.repeat(+at(c, 'c') || 1) : c.localName === 'tab' ? '\t' : c.localName === 'line-break' ? '\n' : c.localName === 'annotation' ? '' : tx(c); return s; };
  return tbN(X, 'table').map(t => { const rows = []; for (const r of tbN(t, 'table-row')) { const L = []; for (const c of r.children) if (/^(covered-)?table-cell$/.test(c.localName)) { const v = [...c.children].filter(p => p.localName === 'p').map(tx).join('\n'), n = +at(c, 'number-columns-repeated') || 1; for (let i = 0; i < Math.min(n, v ? 400 : 60) && L.length < 400; i++) L.push(v); } const e = L.every(q => !q), n = +at(r, 'number-rows-repeated') || 1; for (let i = 0; i < (e ? Math.min(n, 1) : n) && rows.length < 60000; i++) rows.push(L.slice()); } return { name: at(t, 'name'), rows }; });
}
async function tbRead(f) {
  if (f.size > 6e7) throw new Error('Die Tabelle ist zu groß'); const u = new Uint8Array(await f.arrayBuffer()), n = f.name || '';
  if (u[0] === 0xD0 && u[1] === 0xCF) throw new Error('Das alte Excel-Format .xls lässt sich nicht lesen, auch keine Tabelle mit Kennwort. Bitte in Excel ohne Kennwort als .xlsx speichern.'); if (/\.numbers$/i.test(n)) throw new Error('Numbers-Dateien lassen sich nicht lesen. Bitte in Numbers als Excel oder CSV exportieren.');
  let S1; if (u[0] === 80 && u[1] === 75) S1 = /\.ods$/i.test(n) ? tbOds(u) : tbXlsx(u); else S1 = [{ name: '', rows: tbCsv(tbText(u)) }];
  S1 = S1.filter(s => s.rows.some(r => r.some(c => c && c.trim()))); if (!S1.length) throw new Error('Die Tabelle ist leer'); return S1;
}
/* Aus Zeilen Spaltennamen und Daten machen. Leere Zeilen und leere Spalten am Rand fallen weg */
function tbTable(rows, head = true) {
  rows = rows.map(r => r.map(c => String(c ?? '').trim())).filter(r => r.some(Boolean)); if (!rows.length) return { cols: [], rows: [] }; const n = rows.reduce((m, r) => { let k = r.length; while (k && !r[k - 1]) k--; return Math.max(m, k); }, 0);
  const H = head ? rows[0] : [], keep = Array.from({ length: n }, (_, i) => i).filter(i => rows.some(r => r[i])), cols = []; for (const i of keep) cols.push(tbName(H[i], cols, i)); return { cols, rows: rows.slice(head ? 1 : 0).map(r => keep.map(i => r[i] || '')) };
}
function tbName(s, cols, i) { s = String(s || '').replace(/[{}«»]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) || spT('Spalte') + ' ' + (i + 1); const has = q => cols.some(c => c.toLowerCase() === q.toLowerCase()); let q = s, k = 2; while (has(q)) q = s + ' ' + k++; return q; }
