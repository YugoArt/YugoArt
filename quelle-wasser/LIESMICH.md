# Rechenkern für lib/wasser.js

`wasser.c` rechnet das fließende Wasser: eigene Umsetzung des FLIP-Verfahrens für YugoArt, kein fremder Code.

Übersetzen mit clang und wasm-ld: `sh wasser-bauen.sh`. Das Skript trägt zwei Fassungen in `lib/wasser.js` ein, mit und ohne 128-Bit-Rechenwerk. Beide ergeben dieselben Zahlen.
