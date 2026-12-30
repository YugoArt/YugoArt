# Schreibt Anleitung, README und Beispiel nach js/pluginhilfe.js, damit das Programm sie ohne Internet speichern kann.
import json, pathlib
d = pathlib.Path(__file__).resolve().parent
r = lambda n: json.dumps((d / n).read_text(encoding='utf-8'), ensure_ascii=False).replace('</', '<\\/')
(d.parent / 'js/pluginhilfe.js').write_text('/* Erzeugt von plugins/einbetten.py, nicht von Hand ändern */\nconst PLDOC = { de: %s, en: %s, ex: %s };\n' % (r('ANLEITUNG.md'), r('README.md'), r('beispiel.yugoplugin.js')), encoding='utf-8')
