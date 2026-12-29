"""Baut lib/pdfjs.js aus pdfjs-dist 3.11.174 (legacy). Aufruf: python3 bauen.py <package-ordner> <esbuild> <ziel>
Geändert wird nur der Farbteil: Zu jeder Farbe kommen die CMYK-Werte mit, wenn die Datei welche enthält."""
import re, subprocess, sys, pathlib
P, ES, OUT = sys.argv[1:4]; B = pathlib.Path(P) / 'legacy/build'
w = (B / 'pdf.worker.js').read_text(); n0 = w.count('getRgb(args, 0)')
i = w.index('case _util.OPS.setFillColor:\n', 13000 * 20); i = w.index("            cs = stateManager.state.fillColorSpace;\n            args = cs.getRgb(args, 0);"); j = w.index('case _util.OPS.shadingFill:', i)
b = w[i:j]; b, k = re.subn(r'args = ([\w.$]+)\.getRgb\(args, 0\);', r'args = fhCol(\1, args);', b); assert k == 10, k
w = w[:i] + b + w[j:]
helper = '''/* Freihand: CMYK-Werte in Prozent zu einer Farbe, sonst null */
function fhCmyk(cs, src) {
  if (cs.name === "DeviceCMYK") return [0, 1, 2, 3].map(i => Math.round(Math.min(1, Math.max(0, src[i])) * 1000) / 10);
  if (cs.tintFn && cs.base) { const t = new Float32Array(cs.base.numComps); cs.tintFn(src, 0, t, 0); return fhCmyk(cs.base, t); }
  return null;
}
function fhCol(cs, src) { const c = cs.getRgb(src, 0), k = fhCmyk(cs, src), r = [c[0], c[1], c[2]]; if (k) r.push(k); return r; }
'''
a = w.index('const cssColorBase ='); e = w.index('let background = "transparent"', a); s = w[a:e]
s = re.sub(r'const (cssColor\w*) = _util\.Util\.makeHexColor\([^;]*;', lambda m: '', s)
s = s.replace('colorStops.push([0, cssColorBase]);', 'const fhAt = i => { const q = new Float32Array(cs.numComps); ratio[0] = t0 + i * step; fn(ratio, 0, q, 0); return fhCol(cs, q); };\n    colorStops.push([0, fhAt(0)]);').replace('colorStops.push([iPrev / NUMBER_OF_SAMPLES, cssColor]);', 'colorStops.push([iPrev / NUMBER_OF_SAMPLES, fhAt(iPrev)]);').replace('colorStops.push([1, cssColor]);', 'colorStops.push([1, fhAt(NUMBER_OF_SAMPLES)]);')
assert s.count('fhAt(') == 3 and 'cssColor' not in s; w = w[:a] + s + w[e:]
w = helper + w
def mini(t): return subprocess.run([ES, '--minify', '--legal-comments=inline'], input=t, capture_output=True, text=True, check=True).stdout
pathlib.Path(OUT).write_text('/*! pdf.js 3.11.174, Mozilla, Apache 2.0. Farbteil geändert (CMYK-Werte), siehe quelle-pdfjs/bauen.py */\n' + mini((B / 'pdf.js').read_text()) + mini(w))
