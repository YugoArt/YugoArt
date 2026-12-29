#!/bin/sh
# Baut lib/libcdr.js aus libcdr 0.1.7 (geaendert), librevenge 0.0.5, lcms2 2.14 und zlib 1.3.1.
# S: Ordner aus dem libfreehand-Bau (rv, lcms, z, binc); dessen uebersetzte Teile in S/obj werden wiederverwendet
set -e
S=${S:-/tmp/src}; C=${C:-/tmp/src2/cdrp}; O=${O:-/tmp/src2/obj}; mkdir -p $O
INC="-I$C/inc -I$C/src/lib -I$S/rv/inc -I$S/lcms/include -I$S/z -isystem $S/binc"
CXXF="-O2 -std=c++14 -fexceptions -DNDEBUG -DLIBCDR_BUILD -DVERSION=\"0.1.7\" -DU_USING_ICU_NAMESPACE=0 -Wno-deprecated"
for f in $C/src/lib/*.cpp; do [ $O/$(basename $f).o -nt $f ] || echo "em++ $CXXF $INC -c $f -o $O/$(basename $f).o"; done | xargs -P 4 -I{} sh -c '{}'
em++ -O2 -fexceptions $O/*.o $S/obj/RVNG*.o $S/obj/cms*.o $S/obj/z_*.o -o $O/libcdr.js -sSINGLE_FILE=1 -sWASM=0 -sMODULARIZE=1 -sEXPORT_NAME=LibCdr -sALLOW_MEMORY_GROWTH=1 -sFILESYSTEM=0 -sENVIRONMENT=web,node \
 -sEXPORTED_FUNCTIONS=_cdr_parse,_cdr_result,_cdr_result_size,_cdr_free,_malloc,_free -sEXPORTED_RUNTIME_METHODS=HEAPU8
