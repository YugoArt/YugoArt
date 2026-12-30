#!/bin/bash
# Baut lib/aac.js aus dem Quelltext. Braucht Emscripten 4.0.21 (emcc im Pfad), make, node und npx.
# Eine geänderte FFmpeg-Fassung einsetzen: FFMPEG_PATH=/pfad/zu/ffmpeg ./build.sh
set -e
HIER="$(cd "$(dirname "$0")" && pwd)"
BAU="${BAU:-$(mktemp -d)}"
cd "$BAU"
tar xf "$HIER/mediabunny-aac-encoder-1.66.8.tar.xz"
if [ -z "$FFMPEG_PATH" ]; then tar xf "$HIER/ffmpeg-60a2818f.tar.xz"; FFMPEG_PATH="$BAU/ffmpeg-60a2818f"; fi
cd "$FFMPEG_PATH"
emconfigure ./configure --target-os=none --arch=x86_32 --enable-cross-compile \
  --disable-asm --disable-x86asm --disable-inline-asm --disable-programs --disable-doc \
  --disable-debug --disable-all --disable-everything --disable-autodetect --disable-pthreads \
  --disable-runtime-cpudetect --enable-avcodec --enable-encoder=aac \
  --cc=emcc --cxx=em++ --ar=emar --ranlib=emranlib \
  --extra-cflags="-DNDEBUG -Oz -flto -msimd128" --extra-ldflags="-Oz -flto"
emmake make -j"$(nproc)"
cd "$BAU/mediabunny-1.66.8/packages/aac-encoder"
emcc src/bridge.c "$FFMPEG_PATH/libavcodec/libavcodec.a" "$FFMPEG_PATH/libavutil/libavutil.a" \
  -I"$FFMPEG_PATH" -s MODULARIZE=1 -s EXPORT_ES6=1 -s SINGLE_FILE=1 -s ALLOW_MEMORY_GROWTH=1 \
  -s ENVIRONMENT=web,worker -s FILESYSTEM=0 -s MALLOC=emmalloc -s SUPPORT_LONGJMP=0 \
  -s EXPORTED_RUNTIME_METHODS=cwrap,HEAPU8 -s EXPORTED_FUNCTIONS=_malloc,_free \
  -msimd128 -flto -Oz -o build/aac.js
npx --yes esbuild@0.25.12 src/encode.worker.ts --bundle --minify --format=iife --target=es2021 \
  --define:import.meta.url='""' --legal-comments=none --external:module --external:worker_threads --tsconfig-raw='{}' --outfile="$BAU/worker.js"
node -e '
const f=require("fs"),[,w,z]=process.argv;
const alt=f.readFileSync(z,"utf8"),kopf=alt.slice(0,alt.indexOf("window.AACWORK"));
f.writeFileSync(z,kopf+"window.AACWORK = "+JSON.stringify(f.readFileSync(w,"utf8")).replace(/<\/script/gi,"<\\/script")+";\n");
' "$BAU/worker.js" "${ZIEL:-$HIER/../lib/aac.js}"
echo "fertig: lib/aac.js. Danach build.py ausführen."
