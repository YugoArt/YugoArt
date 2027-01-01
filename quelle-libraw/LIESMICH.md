# lib/libraw.js

Liest RAW-Fotos von Kameras. Läuft als eigener Worker, austauschbar und getrennt vom Programm.

- LibRaw 0.22.2, LGPL 2.1, unverändert. Quelltext vom Hersteller: https://www.libraw.org/data/LibRaw-0.22.2.tar.gz
- wlibraw 0.3.0 (Anbindung und Bau nach WebAssembly), Apache 2.0, unverändert. Quelltext: `wlibraw-0.3.0.tar.gz`, Herkunft https://gitlab.com/wasmedia/wlibraw
- Darin enthalten: Little CMS 2.16 (MIT), mozjpeg 4.1.5 (IJG und BSD), zlib-ng 2.2.2 (zlib)

Wer die Datei bekommen hat, erhält auf Anfrage mindestens drei Jahre lang auch den vollständigen Quelltext von LibRaw 0.22.2, zum Preis der Übermittlung. Kontakt siehe im Programm unter „Über und Lizenzen“.

## Selbst bauen oder austauschen

LibRaw übersetzen: `wlibraw-0.3.0.tar.gz` auspacken und `npm install && npm run build` aufrufen (braucht Docker). Eine eigene Fassung von LibRaw wird in `native/settings/versions.sh` eingetragen. Danach hier `bash build.sh <Ordner dist> ../lib/libraw.js` (braucht Node mit esbuild und Python), zuletzt `python3 build.py`. Ohne `build.py` genügt es, `index.html` zu öffnen.

Lizenztexte: `lib/lizenzen.txt`.
