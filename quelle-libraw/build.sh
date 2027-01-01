# Baut lib/libraw.js aus dem npm-Paket @wasmedia/wlibraw 0.3.0. Aufruf: bash build.sh <Ordner dist des Pakets> <Ziel>
set -e
cp "$1"/api.js "$1"/file.js "$1"/image.js "$1"/params.js "$1"/dispose.js "$1"/types.js "$1"/wlibraw.js .
npx esbuild raw-bundle.mjs --bundle --minify --format=iife --platform=browser --external:node:* --target=es2022 --outfile=worker-fertig.js
python3 - "$1" "$2" <<'P'
import base64,json,sys
js=open('worker-fertig.js',encoding='utf8').read(); w=base64.b64encode(open(sys.argv[1]+'/wlibraw.wasm','rb').read()).decode()
open(sys.argv[2],'w',encoding='utf8').write('/* LibRaw 0.22.2 (LGPL 2.1), wlibraw 0.3.0 (Apache 2.0). Quelltext und Bau: quelle-libraw */\nwindow.LIBRAW={js:'+json.dumps(js)+',wasm:"'+w+'"};\n')
P
