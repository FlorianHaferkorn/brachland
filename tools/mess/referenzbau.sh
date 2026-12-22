#!/usr/bin/env bash
# Baut drei lokale Referenzen getrennt vom Standardspiel, ohne Arbeitsstände zu überschreiben.
set -euo pipefail
if [[ $# != 2 ]]; then
  echo 'Aufruf: bash tools/mess/referenzbau.sh Quellenordner NeuerAusgabeordner' >&2
  exit 2
fi
q=$(cd "$1" && pwd)
werk=$(cd "$(dirname "$0")" && pwd)
blender="${BRACHLAND_BLENDER:-blender}"
if [[ "$blender" == blender ]] && ! command -v blender >/dev/null; then
  blender=/Applications/Blender.app/Contents/MacOS/Blender
fi
export PYTHONDONTWRITEBYTECODE=1 OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
export UV_THREADPOOL_SIZE=1 VIPS_CONCURRENCY=1 TSX_DISABLE_CACHE=1
(cd "$q" && shasum -a 256 -c Quellen.sha256)
mkdir "$2"
ziel=$(cd "$2" && pwd)
backen(){
  local skript="$1"
  shift
  "$blender" --factory-startup -b -t 1 -Y --python-exit-code 1 --python "$skript" -- "$@"
}
m="$q/menschen"
t="$q/tiere"
w="$q/regenten"
backen "$m/referenz02/werkstoffe.py" "$m/runde1501/final/brachgaengerin-kombiniert.glb" \
  "$m/runde1116/final/atlas.json" "$ziel/stoff" > "$ziel/stoff.log" 2>&1
node "$m/referenz02/packen.mjs" "$m/referenz01/final/brachgaengerin-referenz01.glb" \
  "$ziel/stoff/grundfarbe.png" "$ziel/stoff/normale.png" "$ziel/stoff/rauheit.png" "$ziel/material.glb" > "$ziel/stoff.json"
node "$m/referenz02/jackenform.mjs" "$ziel/material.glb" "$ziel/brachgaengerin.glb" > "$ziel/form.json"
backen "$t/referenz01/backe_endwirt.py" --bau07 "$t/runde1319/bau07/spuerfuchs-endwirt-1319.glb" \
  --quelle "$t/runde1134/endwirt/marionette-endwirt.blend" --ausgabe "$ziel/fuchs" > "$ziel/fuchs.log" 2>&1
mv "$ziel/fuchs/spuerfuchs-endwirt.glb" "$ziel/marionettenfuchs.glb"
backen "$w/referenz01/backen.py" "$w/runde1318/pilot-final/flussvater-material.glb" "$ziel/wels" > "$ziel/wels.log" 2>&1
mv "$ziel/wels/flussvater-referenz01-farbtreu.glb" "$ziel/flussvater.glb"
node "$werk/blender-referenz01.mjs" --brachgaengerin "$ziel/brachgaengerin.glb" \
  --marionettenfuchs "$ziel/marionettenfuchs.glb" --flussvater "$ziel/flussvater.glb" > "$ziel/pruefung.json"
(cd "$ziel" && shasum -a 256 brachgaengerin.glb marionettenfuchs.glb flussvater.glb)
