"""Setzt die Plugins aus quelle/ zu einzelnen Dateien zusammen. Aufruf: python3 bauen.py CLIPPER_MIN ZIEL"""
import pathlib, sys
Q = pathlib.Path(__file__).resolve().parent; clip = pathlib.Path(sys.argv[1]); Z = pathlib.Path(sys.argv[2]); Z.mkdir(parents=True, exist_ok=True)
H = {'pinsel': 'Freude-Pinsel', 'effekte': 'Freude-Effekte', 'filter': 'Freude-Filter', 'ki-gratisnetz': 'KI im Gratis-Netz (AI Horde)', 'ki-eigener-computer': 'KI auf dem eigenen Computer'}
g = (Q / 'gemeinsam.js').read_text()
for n, t in H.items():
    s = Q / f'{n}.src.js'
    if not s.exists(): continue
    c = ''
    if n == 'effekte':
        c = '\n/* ---- Clipper 6.4.2, Copyright Angus Johnson 2010-2017, JavaScript von Timo. Boost Software License 1.0, http://www.boost.org/LICENSE_1_0.txt ---- */\n' + clip.read_text() + '\n'
    (Z / f'{n}.yugoplugin.js').write_text(f'/* {t}: ein Plugin für YugoArt. Lizenz: Apache-2.0' + (', enthaltene Bibliothek Clipper: Boost Software License 1.0' if c else '') + ' */\n(() => {\n' + g + c + s.read_text() + '})();\n')
    print(n, (Z / f'{n}.yugoplugin.js').stat().st_size)
