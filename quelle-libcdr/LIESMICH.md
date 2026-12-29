# lib/libcdr.js

Leser für CorelDRAW (.cdr) und Corel Presentation Exchange (.cmx), mit Emscripten 3.1.6 nach JavaScript übersetzt (`build.sh`, braucht die übersetzten Teile aus `quelle-libfreehand/build.sh`).

- libcdr 0.1.7, MPL 2.0, geändert. Geänderter Quelltext: `libcdr-geaendert.tar.gz`, Unterschiede: `aenderungen.txt`
- librevenge 0.0.5, MPL 2.0 oder LGPL 2.1, unverändert
- Little CMS 2.14, MIT
- zlib 1.3.1, zlib-Lizenz

Geändert wurden: Ausgabe als JSON statt SVG, CMYK-Werte, alle Verlaufsarten mit allen Farben, Lage und Drehung von Text und Bildern, Strichfolgen, Textkodierung über den Browser statt ICU. Behoben: Verläufe aus CorelDRAW X4 ohne Farbprofil; ein unlesbarer Eintrag verwirft nicht mehr die ganze Zeichnung.
