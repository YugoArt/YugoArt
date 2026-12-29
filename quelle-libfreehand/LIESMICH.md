# lib/libfreehand.js

Leser für FreeHand 3 bis MX, mit Emscripten 3.1.6 nach JavaScript übersetzt (`build.sh`, Quellen unter $S).

- libfreehand 0.1.2, MPL 2.0, geändert. Geänderter Quelltext: `libfreehand-0.1.2-freihand.tar.gz`, Unterschiede: `aenderungen.diff`
- librevenge 0.0.5, MPL 2.0 oder LGPL 2.1, unverändert
- Little CMS 2.14, MIT
- zlib 1.3.1, zlib-Lizenz

Dazu im Ordner lib/: pako 1.0.11 (MIT und zlib-Lizenz), UTIF.js 3.1.0 (MIT).

Geändert wurden unter anderem: Ausgabe als JSON statt SVG, CMYK-Werte, Ebenen, Strichfolgen, Linsen und Muster, Stufenzahl von Überblendungen; außerdem Fehler bei
mehreren Seiten, bei der Füllregel und bei verschachtelten Gruppen.
