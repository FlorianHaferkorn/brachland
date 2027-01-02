#!/bin/zsh
# D1844 · Kleid, Hals, Hände und Lappen des Wirts am Tresen neu bauen. Im Wurzelordner des Repos: zsh tools/schneiderei/tresen/tresen.sh
# Ausgangspunkt ist die feste Haltung ausgang.json, das Ergebnis hängt also nicht vom vorigen Lauf ab.
# Dauer auf dem M1 rund zwei Minuten. Braucht python3 mit numpy, scipy, opencv, matplotlib und pillow sowie clang. Zwischenstände liegen in .cache/tresen.
set -e
Z=${0:A:h}; export TRESEN_ARBEIT=${TRESEN_ARBEIT:-$PWD/.cache/tresen}; mkdir -p $TRESEN_ARBEIT
clang -O3 -shared -o $TRESEN_ARBEIT/rast.dylib $Z/rast.c
cp $Z/mittel.json $TRESEN_ARBEIT/   # Immer der eingecheckte Stand; neue Werte aus mittel.py erst hierher zurückkopieren, dann bauen
node --import tsx $Z/stand.ts $TRESEN_ARBEIT/stand ausgang
cd $TRESEN_ARBEIT
for s in kopfbild kopflage pose form haltung; do python3 -B $Z/$s.py; done   # Haltung lösen und in content/lebendig.json eintragen
(cd $Z/../../..; node --import tsx $Z/stand.ts $TRESEN_ARBEIT/stand-neu)
for s in kleid tresenstoff binde; do python3 -B $Z/$s.py; done
cd $Z/../../..
node --import tsx tools/schneiderei/tresenpaket.mjs $TRESEN_ARBEIT/binde.json $TRESEN_ARBEIT/farbe.png $TRESEN_ARBEIT/form-n.png $TRESEN_ARBEIT/haut.png ${ZIEL:-public/figuren/held/m-wirt-tresen.glb}
