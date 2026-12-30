# lib/aac.js

AAC-Kodierer für den Ton in MP4-Filmen, mit Emscripten 4.0.21 nach WebAssembly übersetzt. Läuft als eigener Worker.

- FFmpeg (libavcodec, libavutil), Commit `60a2818f76dcd1fee3155b1791304af104a0fc1b`, LGPL 2.1 oder später, unverändert. Vollständiger Quelltext: `ffmpeg-60a2818f.tar.xz`. Im Kodierer steckt nur der Teil unter LGPL, nichts unter GPL.
- @mediabunny/aac-encoder 1.66.8, MPL 2.0, unverändert. Quelltext: `mediabunny-aac-encoder-1.66.8.tar.xz`

Die mitgelieferte `lib/aac.js` enthält den fertigen Worker aus dem npm-Paket.

## Selbst bauen oder austauschen

`./build.sh` baut den Kodierer aus diesen Quellen und schreibt `lib/aac.js` neu. Mit einer eigenen, geänderten FFmpeg-Fassung: `FFMPEG_PATH=/pfad/zu/ffmpeg ./build.sh`. Danach `python3 build.py`, dann steckt die neue Fassung auch in `YugoArt.html`. Ohne `build.py` genügt es, `index.html` zu öffnen. Das Ergebnis ist nicht bytegleich mit dem npm-Paket, arbeitet aber gleich.

Lizenztexte: `lib/lizenzen.txt`.
