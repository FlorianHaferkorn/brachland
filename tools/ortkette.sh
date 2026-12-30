#!/bin/bash
# BRACHLAND — Ortkette (D476): eine Zielbild-Szene (.blend) in einem Lauf ins Spiel bringen.
#
#   tools/ortkette.sh <zielbild.blend> <name> <terrain.json> [schritte] [ausgabeordner]
#   Beispiel: tools/ortkette.sh .cache/blender/felsmulde/szene4.blend felsmulde .cache/blender/felsmulde/terrain.json
#   schritte (Vorgabe: alle): pruefen,bauten,boden,pflanzen,schatten — z. B. "pflanzen,schatten" für einen Teil. Optionale Zielbildteile: bergruecken,bueschel. uferfelder ergänzt und kachelt einen frisch gepackten Felsmulde-Pflanzenexport.
#
#   ortlicht folgt automatisch auf Änderungen an Bauten, Boden oder Pflanzen mit Ortsakte.
#   Nur Licht aus vorhandenen GLBs: tools/ortkette.sh - felsmulde - ortlicht
# Ergebnis: public/bauten-ziel/<name>-{bauten,wasser,boden,pflanzen,schatten}.glb, ggf. <name>-ortlicht.bin und register.json.
# Anleitung, Prüfpunkte und Fallen: docs/WELT_METHODE.md. Jeder Blender-Lauf hält die Sperre .cache/blender.sperre
# (8 GB Arbeitsspeicher: nie zwei Blender gleichzeitig). Protokolle: .cache/ortkette/<name>/*.log
set -eu
set -o pipefail
export PYTHONUTF8=1   # Umlaute in Akten und Registern auch unter Windows
# Eine Akte liefert dieselben fünf Argumente wie der bisherige Handaufruf.
if [ "${1:-}" = --akte ]; then
  auftrag=$(cd "$(dirname "$0")/.." && node --import tsx tools/ortverfahren.ts "${2:?Ortskennung fehlt}" auftrag)
  if [ "${3:-}" = --plan ]; then printf '%s\n' "$auftrag"; exit 0; fi
  set --
  while IFS= read -r wort; do set -- "$@" "$wort"; done <<< "$auftrag"
fi
BLEND="${1:?zielbild.blend fehlt}"; NAME="${2:?name fehlt}"; TERRAIN="${3:?terrain.json fehlt}"; SCHRITTE="${4:-pruefen,bauten,boden,pflanzen,schatten}"
cd "$(dirname "$0")/.." || exit 1
AUSGABE="${5:-public/bauten-ziel}"; LOG=.cache/ortkette/$NAME; SPERRE="$PWD/.cache/blender.sperre"
[[ "$NAME" =~ ^[a-z0-9][a-z0-9_-]*$ ]] || { echo "FEHLER: ungültiger Ortsname"; exit 1; }
AKTE="tools/ort/$NAME.json"
export SPIELBODEN=0
if [ -f "$AKTE" ]; then
  export SZENE_AKTE="$AKTE"
  SPIELBODEN=$(python3 -c 'import json,sys; print(int(json.load(open(sys.argv[1])).get("export",{}).get("boden") is False))' "$AKTE")
fi
IFS=, read -r -a teile <<< "$SCHRITTE"
for t in "${teile[@]}"; do
  case "$t" in
    pruefen|bauten|boden|pflanzen|schatten|bergruecken|bueschel|ortlicht) ;;
    uferfelder) [ "$NAME" = felsmulde ] || { echo "FEHLER: Uferfelder gehören zur Felsmulde"; exit 1; } ;;
    *) echo "FEHLER: unbekannter Schritt '$t'"; exit 1 ;;
  esac
done
mkdir -p "$AUSGABE" "$LOG"
if [ "$SCHRITTE" != ortlicht ]; then
  [ -f "$BLEND" ] || { echo "FEHLER: $BLEND gibt es nicht"; exit 1; }
  [ "$SPIELBODEN" = 1 ] || [ -f "$TERRAIN" ] || { echo "FEHLER: $TERRAIN gibt es nicht"; exit 1; }
fi
will() { case ",$SCHRITTE," in *",$1,"*) return 0;; *) return 1;; esac; }
blender_lauf() {   # blender_lauf <protokoll> <argumente…>
  local log="$1"; shift
  until mkdir "$SPERRE" 2>/dev/null; do sleep 0.5; done
  local rc=0
  PYTHONUNBUFFERED=1 "${BLENDER:-blender}" --background "$BLEND" --python-use-system-env --python-exit-code 1 "$@" > "$log" 2>&1 || rc=$?
  rmdir "$SPERRE" 2>/dev/null; sleep 5
  if grep -aq "Traceback" "$log"; then echo "FEHLER in $log:"; grep -a -A6 "Traceback" "$log" | head -12; return 1; fi
  [ $rc -eq 0 ] || { echo "FEHLER: Blender endete mit $rc (137 = Speicher) — siehe $log"; return 1; }
}
register_merke() {   # Register-Einträge, die szenenexport beim Neuschreiben verliert, wieder anhängen
  python3 - "$ZIEL/register.json" "$NAME" "$@" <<'PY'
import json, sys, os
p, name, teile = sys.argv[1], sys.argv[2], sys.argv[3:]
r = json.load(open(p))
for b in r['bauwerke']:
    if b['name'] == name:
        for t in teile:
            if t not in b['dateien']: b['dateien'].append(t)
        print('REGISTER', name, b['dateien'], 'Spielgelände' if os.environ['SPIELBODEN']=='1' else ('boden ok' if 'boden' in b else 'boden FEHLT'))
json.dump(r, open(p, 'w'), indent=1, ensure_ascii=False)
PY
}

if will pruefen; then
  echo "== 1/5 prüfen: Bildpfade der Szene (fehlende Bilder backen magenta)"
  cat > "$LOG/pruefen.py" <<'PY'
import bpy, os
fehlt = [im.name for im in bpy.data.images if im.source == 'FILE' and not im.packed_file and not os.path.exists(bpy.path.abspath(im.filepath))]
print('BILDER', len(bpy.data.images), 'fehlen', len(fehlt), fehlt[:8])
print('OBJEKTE', len(bpy.data.objects), 'Spielgelände' if os.environ['SPIELBODEN']=='1' else ('terrain ok' if 'terrain' in bpy.data.objects else 'terrain FEHLT'))
PY
  blender_lauf "$LOG/pruefen.log" --python "$LOG/pruefen.py" || exit 1
  grep -a "^BILDER\|^OBJEKTE" "$LOG/pruefen.log"
  grep -aq "fehlen 0 " "$LOG/pruefen.log" || { echo "FEHLER: Bilder fehlen — Pfade in der .blend reparieren (docs/WELT_METHODE.md, Falle 1)"; exit 1; }
  [ "$SPIELBODEN" = 1 ] || grep -aq "terrain ok" "$LOG/pruefen.log" || { echo "FEHLER: kein Objekt 'terrain' in der Szene"; exit 1; }
fi

[ "$SCHRITTE" != pruefen ] || exit 0
# Jeder Lauf backt und packt in einem eigenen Ordner. Ein abgebrochener Export
# darf weder Rohdateien noch sein vorläufiges Register ins Spiel schieben.
ZIEL=$(mktemp -d "$LOG/export.XXXXXX")
if [ -f "$AUSGABE/register.json" ]; then
  cp "$AUSGABE/register.json" "$ZIEL/vorher.json"
  cp "$ZIEL/vorher.json" "$ZIEL/register.json"
fi
quelle() {
  if [ -f "$ZIEL/$NAME-$1.glb" ]; then echo "$ZIEL/$NAME-$1.glb"; else echo "$AUSGABE/$NAME-$1.glb"; fi
}
if will bauten; then
  echo "== 2/5 Bauten aus $BLEND backen"
  SZENE_ZIEL=1 SZENE_TERRAIN="$TERRAIN" blender_lauf "$LOG/bauten.log" --python tools/szenenexport.py -- "$ZIEL" "$NAME" 1024 || exit 1
  # Der Exporter trägt nur die vorhandenen Teile ein. Ein trockener Ort
  # braucht kein Wasser; eine alte Wasserdatei gehört nicht zum neuen Backlauf.
  teile=()
  for t in bauten gruen wasser; do
    if [ -f "$ZIEL/$NAME-$t.glb" ]; then teile+=("$ZIEL/$NAME-$t.glb"); fi
  done
  [ "${#teile[@]}" -gt 0 ] || { echo "FEHLER: keine Bauten-, Grün- oder Wassergeometrie exportiert"; exit 1; }
  if [ "$SPIELBODEN" = 1 ]; then
    node --import tsx tools/bautenpack.ts --haus --kante 2048 "${teile[@]}"
    if python3 -c 'import json,sys; sys.exit(not json.load(open(sys.argv[1]))["export"]["auslassen"])' "$AKTE"; then
      [ -s "$ZIEL/$NAME-efeu-ao.json" ] || { echo "FEHLER: Verdeckung der Blätter fehlt"; exit 1; }
      node --input-type=module -e "import sharp from 'sharp'; process.stdout.write(await sharp('public/material/haus6/bruch-relief.webp').extractChannel(3).resize(185,185).raw().toBuffer())" > "$ZIEL/hoehe.raw"
      python3 -B tools/hausbau/vorlage.py "$AKTE" "$ZIEL/hoehe.raw" "$ZIEL/vorlage"
      node --import tsx tools/bautenpack.ts --haus --instanz --blatt-ao "$ZIEL/$NAME-efeu-ao.json" --aus "$ZIEL/$NAME-efeu.glb" "$ZIEL/vorlage/efeu.json"
      # Vorhandene Spielnetze und Zuschnitte gegen die Quelle prüfen. Die
      # Veröffentlichung darf keine veralteten Standortdaten überspielen.
      python3 -B tools/hausbau/vorlagerand.py "$AKTE" "$ZIEL/vorlage/rand.json" |
        node tools/hausbau/vorlagerand.mjs "$ZIEL/vorlage/horste.glb"
      nummer=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["hausbau"]["haus"])' "$AKTE")
      cmp "$ZIEL/vorlage/rand.json" "content/hausblaetter/zuschnitte/vorlagerand-$nummer.json"
      cmp "$ZIEL/vorlage/horste.glb" "$AUSGABE/vorlage-blueten.glb"
      register_merke efeu
    fi
    if [ -d "$ZIEL/backbilder" ]; then mv "$ZIEL/backbilder" "$ZIEL-backbilder"; fi
  else
    npx tsx tools/bautenpack.ts --kante 2048 "${teile[@]}"
  fi
  python3 - "$ZIEL/register.json" "$ZIEL/vorher.json" "$NAME" <<'PYMETA'
import json, os, sys
neu, alt, name = sys.argv[1:]
if os.path.isfile(alt):
    vorher = next((b for b in json.load(open(alt))['bauwerke'] if b['name'] == name), {})
    register = json.load(open(neu))
    ort = next(b for b in register['bauwerke'] if b['name'] == name)
    for teil in vorher.get('dateien', []):
        if teil not in {'bauten', 'gruen', 'wasser'} and teil not in ort['dateien']:
            ort['dateien'].append(teil)
    for feld in ('boden', 'weltStandard'):
        if feld in vorher: ort[feld] = vorher[feld]
    with open(neu, 'w') as f: json.dump(register, f, ensure_ascii=False, indent=1)
PYMETA
fi
if will boden && [ "$SPIELBODEN" = 0 ]; then
  echo "== 3/5 boden: Scan-Boden backen (10–12 min)"
  blender_lauf "$LOG/boden.log" --python tools/bodenexport.py -- "$ZIEL" "$NAME" 30 4096 || exit 1
  npx tsx tools/bautenpack.ts --kante 2048 "$ZIEL/$NAME-boden.glb"
fi
if will pflanzen; then
  echo "== 4/5 pflanzen: Gras, Kraut, Efeu, Laub als Instanzen (3–5 min)"
  blender_lauf "$LOG/pflanzen.log" --python tools/pflanzenexport.py -- "$ZIEL" "$NAME" || exit 1
  grep -a "^PFLANZEN\|^AUSGERECHNET" "$LOG/pflanzen.log" | cut -c1-110
  npx tsx tools/bautenpack.ts --kante 1024 --instanz "$ZIEL/$NAME-pflanzen.glb"
fi
if [ "$NAME" = felsmulde ] && { will pflanzen || will uferfelder; }; then
  lauf=$(mktemp -d "$LOG/ufer.XXXXXX") || exit 1
  for t in boden bauten wasser pflanzen; do ln "$(quelle "$t")" "$lauf/$NAME-$t.glb"; done
  npx tsx tools/uferpflanzen.ts "$lauf/$NAME" "$lauf/ufer.glb" || exit 1
  npx tsx tools/bautenpack.ts --verlustfrei --pflanzenfelder --aus "$lauf/felder.glb" "$lauf/ufer.glb" || exit 1
  mv "$lauf/felder.glb" "$ZIEL/$NAME-pflanzen.glb" || exit 1
fi
if will pflanzen || will uferfelder; then
  # D741: ohne Auffüllung zieht der schwarze Leerraum der Atlanten Gras in der Ferne auf die halbe Helligkeit
  npx tsx tools/laubstreu.ts "$ZIEL/$NAME-pflanzen.glb" || exit 1
  npx tsx tools/atlasrand.ts "$ZIEL/$NAME-pflanzen.glb" || exit 1
fi
if will schatten; then
  echo "== 5/5 schatten: grobe Schattenhülle"
  node tools/schattenhuelle.mjs "$(quelle bauten)" "$ZIEL/$NAME-schatten.glb" 0.1 0.01 2>&1 | tail -1
  register_merke schatten
fi
if will bergruecken; then
  blender_lauf "$LOG/bergruecken.log" --python tools/bergrueckenexport.py -- "$ZIEL/$NAME-bergruecken.glb" || exit 1
  if [ "$NAME" = felsmulde ]; then
    SZENE_ZIELORDNER="$ZIEL" npx tsx tools/fernhang.ts || exit 1
    register_merke bergruecken fernhang
  else
    register_merke bergruecken
  fi
fi
if will bueschel; then
  # scanlagen/scanbacken verlangen neue Ausgabepfade. Ein fehlgeschlagener Lauf lässt
  # dadurch die bisherige Spielkrone samt Register intakt.
  lauf=$(mktemp -d "$LOG/bueschel.XXXXXX") || exit 1
  blender_lauf "$lauf/lagen.log" --python tools/laubbueschel/scanlagen.py -- "$lauf/lagen.json" || exit 1
  node tools/laubbueschel/scanbacken.mjs "$lauf/lagen.json" .cache/cc0 "$lauf/krone.glb" > "$lauf/backen.log" 2>&1 || exit 1
  mv "$lauf/krone.glb" "$ZIEL/$NAME-bueschel.glb" || exit 1
  register_merke bueschel
fi
if will ortlicht || will bauten || will boden || will pflanzen || will uferfelder || will bueschel; then
  # Alte GLBs können nach einem Teilbacklauf noch im Ordner liegen. Nur die
  # im neuen Register aktiven Netze dürfen zur Beleuchtung beitragen.
  if [ "$SPIELBODEN" = 1 ]; then
    node --import tsx tools/ortlicht.ts "$NAME" "$(quelle bauten)" - "$ZIEL/$NAME-ortlicht.bin"
    [ -s "$ZIEL/$NAME-ortlicht.bin" ] || { echo "FEHLER: Ortslicht fehlt"; exit 1; }
  elif [ -f "tools/ort/$NAME.json" ] && lichtteile=$(python3 - "$ZIEL/register.json" "$NAME" <<'PYLICHT'
import json, sys
with open(sys.argv[1]) as f:
    ort = next(b for b in json.load(f)['bauwerke'] if b['name'] == sys.argv[2])
if not {'bauten', 'boden'}.issubset(ort['dateien']):
    sys.exit(1)
print(' '.join(t for t in ['pflanzen', 'bueschel'] if t in ort['dateien']))
PYLICHT
)
  then
    echo "== ortlicht: Licht aus gepackten Bauten und Boden berechnen"
    gruen=()
    for teil in $lichtteile; do
      gruen+=("$(quelle "$teil")")
    done
    if [ "${#gruen[@]}" -gt 0 ]; then
      # Das Grundlicht ist unabhängig von der Vegetation. Bei erneutem
      # Pflanzenexport nur den Durchlass neu berechnen.
      basis=$(python3 - "$NAME" "$(quelle bauten)" "$(quelle boden)" <<'PYHASH'
from pathlib import Path
import hashlib, json, sys
h = hashlib.sha256()
for p in ['tools/ortlicht.ts', 'tools/ortlogik.ts', *sys.argv[2:]]:
    h.update(hashlib.sha256(Path(p).read_bytes()).digest())
sonne = json.loads(Path('tools/ort/' + sys.argv[1] + '.json').read_text())['sonne']
h.update(json.dumps(sonne, sort_keys=True).encode())
print(h.hexdigest())
PYHASH
)
      grund="$LOG/grund-$basis.bin"
      if [ ! -f "$grund" ]; then
        npx tsx tools/ortlicht.ts "$NAME" "$(quelle bauten)" "$(quelle boden)" "$ZIEL/grund.bin"
        mv "$ZIEL/grund.bin" "$grund"
      fi
      npx tsx tools/pflanzenlicht.ts "$grund" "$ZIEL/$NAME-ortlicht.bin" "${gruen[@]}"
    else
      npx tsx tools/ortlicht.ts "$NAME" "$(quelle bauten)" "$(quelle boden)" "$ZIEL/$NAME-ortlicht.bin"
    fi
    [ -s "$ZIEL/$NAME-ortlicht.bin" ] || { echo "FEHLER: leere oder fehlende Lichtdatei"; exit 1; }
  elif will ortlicht; then
    echo "FEHLER: ortlicht braucht eine Ortsakte und registrierte Bauten und Boden für $NAME"
    exit 1
  fi
fi
# Die Ortseinträge anderer, parallel gebackener Orte beim Veröffentlichen erhalten.
python3 - "$ZIEL" "$AUSGABE" "$LOG" "$NAME" <<'PYPUBLISH'
import hashlib, json, os, sys, tempfile
from pathlib import Path
try:
    import fcntl
    def sperren(f): fcntl.flock(f, fcntl.LOCK_EX)
except ImportError:   # Windows. Beide Sperren löst das System selbst, wenn der Lauf abbricht.
    import msvcrt, time
    def sperren(f):
        f.seek(0)
        while True:
            try: return msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
            except OSError: time.sleep(.2)
quelle, ausgabe, log = map(Path, sys.argv[1:4])
name = sys.argv[4]
eintrag = next(b for b in json.loads((quelle / 'register.json').read_text())['bauwerke'] if b['name'] == name)
with (log.parent / 'register.sperre').open('a') as sperre:
    sperren(sperre)
    pfad = ausgabe / 'register.json'
    register = json.loads(pfad.read_text()) if pfad.exists() else {'bauwerke': []}
    vorher = quelle / 'vorher.json'
    alt = json.loads(vorher.read_text()) if vorher.exists() else {'bauwerke': []}
    def ort(r): return next((b for b in r['bauwerke'] if b['name'] == name), None)
    if ort(register) != ort(alt):
        sys.exit(f'FEHLER: Register für {name} wurde parallel geändert. Backlauf wiederholen.')
    for teil in eintrag['dateien']:
        datei = f'{name}-{teil}.glb'
        if not (quelle / datei).is_file() and not (ausgabe / datei).is_file():
            sys.exit(f'FEHLER: registrierte Datei fehlt: {datei}')
    licht = quelle / f'{name}-ortlicht.bin'
    dateien = list(quelle.glob(f'{name}-*.glb'))
    if licht.is_file():
        eintrag['ortlicht'] = hashlib.sha256(licht.read_bytes()).hexdigest()[:16]
        dateien.append(licht)
    elif any((quelle / f'{name}-{teil}.glb').exists() for teil in ('bauten', 'boden')):
        eintrag.pop('ortlicht', None)
    register['bauwerke'] = [b for b in register['bauwerke'] if b['name'] != name] + [eintrag]
    with tempfile.NamedTemporaryFile(mode='w', dir=ausgabe, delete=False) as f:
        json.dump(register, f, ensure_ascii=False, indent=1)
    os.chmod(f.name, (pfad.stat().st_mode & 0o777) if pfad.exists() else 0o644)
    for neu in dateien:
        os.replace(neu, ausgabe / neu.name)
    os.replace(f.name, pfad)
PYPUBLISH
rm -rf "$ZIEL"
echo "FERTIG. Weiter mit Messbild und Bildrate: docs/WELT_METHODE.md, Schritt 4."
