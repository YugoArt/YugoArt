#!/bin/sh
# Übersetzt wasser.c in zwei WebAssembly-Fassungen und trägt sie in lib/wasser.js ein. Braucht clang mit wasm-ld.
set -e; cd "$(dirname "$0")"; Z=${1:-../lib/wasser.js}; T=$(mktemp -d)
F="--target=wasm32 -O3 -ffp-contract=off -fno-math-errno -nostdlib -fvisibility=hidden -mbulk-memory -Wl,--no-entry,--export-dynamic,--strip-all,-z,stack-size=65536"
clang $F -msimd128 -o $T/a.wasm wasser.c
clang $F -mno-simd128 -o $T/b.wasm wasser.c
python3 - "$Z" $T/a.wasm $T/b.wasm <<'PY'
import base64, re, sys
z = open(sys.argv[1], encoding='utf-8').read()
for n, f in (('KERN4', sys.argv[2]), ('KERN1', sys.argv[3])):
    z, k = re.subn(n + r" = '[^']*'", lambda m: n + " = '" + base64.b64encode(open(f, 'rb').read()).decode() + "'", z, count=1)
    assert k == 1, n
open(sys.argv[1], 'w', encoding='utf-8').write(z)
PY
ls -l $T; rm -r $T
