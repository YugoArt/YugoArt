#!/bin/sh
# Baut lib/libfreehand.js aus libfreehand 0.1.2 (geaendert), librevenge 0.0.5, lcms2 2.14 und zlib 1.3.1
set -e
S=${S:-/tmp/src}; O=${O:-/tmp/src/obj}; mkdir -p $O
INC="-I$S/fhp/inc -I$S/fhp/src/lib -I$S/rv/inc -I$S/lcms/include -I$S/z -isystem $S/binc"
CXXF="-O2 -std=c++14 -fexceptions -DNDEBUG -DLIBFREEHAND_BUILD -DVERSION=\"0.1.2\" -DU_USING_ICU_NAMESPACE=0 -Wno-deprecated"
for f in $S/fhp/src/lib/*.cpp; do echo "em++ $CXXF $INC -c $f -o $O/$(basename $f).o"; done > $O/cmds
for f in RVNGBinaryData RVNGProperty RVNGPropertyList RVNGPropertyListVector RVNGString RVNGStringVector RVNGStreamImplementation RVNGMemoryStream RVNGOLEStream RVNGZipStream RVNGDirectoryStream; do echo "em++ $CXXF $INC -c $S/rv/src/lib/$f.cpp -o $O/$f.o"; done >> $O/cmds
for f in $S/lcms/src/*.c; do echo "emcc -O2 $INC -DCMS_NO_PTHREADS -c $f -o $O/$(basename $f).o"; done >> $O/cmds
for f in adler32 crc32 inffast inflate inftrees zutil; do echo "emcc -O2 -I$S/z -c $S/z/$f.c -o $O/z_$f.o"; done >> $O/cmds
xargs -P 4 -I{} sh -c '{}' < $O/cmds
em++ -O2 -fexceptions $O/*.o -o $O/libfreehand.js -sSINGLE_FILE=1 -sWASM=0 -sMODULARIZE=1 -sEXPORT_NAME=LibFreeHand -sALLOW_MEMORY_GROWTH=1 -sFILESYSTEM=0 -sENVIRONMENT=web,node \
 -sEXPORTED_FUNCTIONS=_fh_parse,_fh_result,_fh_result_size,_fh_free,_malloc,_free -sEXPORTED_RUNTIME_METHODS=HEAPU8
