#!/bin/bash
# BRACHLAND — Menüton schneiden (D592, A-62 (3)): Kenney RPG Audio (CC0, opengameart.org/content/50-rpg-sound-effects,
# Paket RPGsounds_Kenney.zip, dasselbe wie in tools/bodentonbau.py) → public/ton/menue/*.ogg.
# Stille vorn weg (−50 dB), auf die Länge gekürzt, 50 ms Abblende, mono 48 kHz, Opus 32 kbit/s in Ogg.
# Herkunft je Datei: assets/HERKUNFT.md „Menüton (D592)“; Zuordnung: content/menueton.json.
#
# Aufruf: bash tools/menuetonbau.sh <ordner mit den entpackten OGG-Dateien des Pakets> public/ton/menue
set -e
Q=$1
Z=$2
mkdir -p "$Z"
schneide() {
  local ziel=$1 quelle=$2 lang=$3
  local st
  st=$(python3 -c "print(max(0,$lang-0.05))")
  ffmpeg -v error -y -i "$Q/$quelle.ogg" -af "silenceremove=start_periods=1:start_threshold=-50dB,atrim=0:$lang,afade=t=out:st=$st:d=0.05" \
    -ac 1 -ar 48000 -c:a libopus -b:a 32k "$Z/$ziel.ogg"
}
schneide blaettern-1 bookFlip1 0.6
schneide blaettern-2 bookFlip2 0.43
schneide blaettern-3 bookFlip3 0.23
schneide oeffnen-1 bookOpen 0.16
schneide schliessen-1 bookClose 0.23
schneide wandern-1 handleSmallLeather 0.3
schneide wandern-2 handleSmallLeather2 0.3
schneide bestaetigen-1 metalLatch 0.26
