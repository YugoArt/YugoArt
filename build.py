"""Baut <Name>.html: eine einzige Datei, die ohne Internet per Doppelklick läuft. Der Name steht in js/angaben.js."""
import base64, json, pathlib, re
R = pathlib.Path(__file__).parent
h = (R / 'index.html').read_text()
h = h.replace('<link rel="stylesheet" href="style.css">', '<style>' + (R / 'style.css').read_text() + '</style>')
fonts = {f'fonts/{p.name}': base64.b64encode(p.read_bytes()).decode() for p in sorted((R / 'fonts').glob('*.ttf'))}
js = lambda m: '<script>' + (R / m[1]).read_text().replace('</script', '<\\/script') + '</script>'
h = re.sub(r'<script src="([^"]+)"></script>', js, h)
lib = {n: (R / f'lib/{n}.js').read_text() for n in ('libfreehand', 'libcdr', 'pdfjs', 'agpsd', 'u2netp', 'koerper3d')}
lib['lizenzen'] = (R / 'lib/lizenzen.txt').read_text()
name = re.search(r"name: '([^']+)'", (R / 'js/angaben.js').read_text())[1]
icc = ''.join('<script>' + p.read_text() + '</script>' for p in sorted((R / 'lib').glob('icc_*.js')))
h = h.replace('</head>', '<script>window.FONTDATA=' + json.dumps(fonts) + ';window.LIBTEXT=' + json.dumps(lib).replace('</', '<\\/') + '</script>' + icc + '</head>', 1)
assert 'patchSearch' not in h, 'Das in den USA patentierte Verfahren darf nicht in die Datei'
(R / f'{name}.html').write_text(h)
print(f'{name}.html', len(h) // 1000, 'KB')
(R / 'LIZENZEN.txt').write_text(lib['lizenzen'].replace('{NAME}', name).replace('[ADRESSE DES QUELLTEXTS EINTRAGEN]', re.search(r"quelltext: '([^']*)'", (R / 'js/angaben.js').read_text())[1]))
