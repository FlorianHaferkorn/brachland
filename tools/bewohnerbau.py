"""
BRACHLAND — Bewohner auf dem Niveau des Zielbilds (D577, D590): MakeHuman-Körper (CC0) auf das Spielskelett gebunden,
Gesichter aus mehreren realen Quellen gemischt.

    blender --background --factory-startup --python tools/bewohnerbau.py -- <figur> [ausgabe.glb]
    blender --background --factory-startup --python tools/bewohnerbau.py -- <figur> --pruef <bild-präfix> [--auch-datei]
    blender --background --factory-startup --python tools/bewohnerbau.py -- --glb <datei.glb> <bild-präfix>   (nur Prüfbilder)
    npx tsx tools/bewohnerpack.ts public/figuren/bewohner/<figur>.glb

Die Bewohner spielen im Spiel die Clips aus `public/figuren/held/held-clips.glb` (UE-Mannequin, 65 Knochen, D176).
Damit Clips, Fußsetzung und Laufzeit unverändert greifen, bekommt jede neue Figur **genau dieses Skelett**: Das
Skelett wird aus der leichten Gestalt (`held/<m|w>-bauer-leicht.glb`) geladen, der MakeHuman-Körper (MPFB, Rig
`game_engine` — dieselben Knochennamen) wird Knochen für Knochen auf dessen Ruhelage gezogen, die Pose ins Netz
geschrieben und das Netz mit den MakeHuman-Gewichten an das Spielskelett gehängt.

**Gesicht gemischt (D590)** — jedes Gesicht trägt mindestens drei Quellen und ist damit keine reale Person:
  1. **Form:** MakeHuman-Ziele (CC0) — Makros mit Herkunftsmischung (`race`), handgewählte Gesichtsziele und eine
     gesäte Mischung weiterer Gesichts- und Asymmetrieziele (`mischung`);
  2. **Hautbild:** zwei bis drei MakeHuman-Häute (CC0, gleiche UV) je Pixel gemischt (`haut`), dazu Hautton, Rötung,
     Äderchen, Wetter (Sonne, Wind), Schmutz der Arbeit;
  3. **Scan-Details:** Poren und Falten aus dem LPS-Kopfscan (Infinite-Realities, CC-BY 3.0; `.cache/cc0/menschen/lps/`)
     — nur das Hochpassrelief und die Farbunruhe, nicht die Form: Der Scan wird über vier Merkmale (Augen, Nase, Mund)
     auf den MakeHuman-Kopf gelegt, an seine Fläche gezogen und in die Kopfkarte gebacken (`lps_uebertragen`).
Der Kopf hat dafür eine **eigene Karte** (eigene UV-Inseln, Material `Haut_Kopf`) — rund doppelte Texeldichte.

Was die Figur trägt, ist Netz und gebackene Karte:
  * **Haut:** Rauheit nach Zonen (T-Zone und Lippen glatter, Wangen rauer, Lidrand nass), Hautmaske im Alpha der
    Farbkarte (das Spiel streut dort Licht unter die Haut, `src/spieler/hautmaterial.ts`);
  * **Augen:** MakeHuman-Augen, darüber eine Hornhaut (Kappe, nass) und ein Tränenrand (Band zwischen Lid und Augapfel);
  * **Haar und Bart als Karten** (D590): eine Kappe aus Strähnenkarte über der Kopfhaut und darauf einzelne Strähnenkarten
    (Bänder mit Alpha), die der Fläche folgen — wie Haarkarten in Echtzeit-Figuren; Atlas `haaratlas`;
  * **Kleidung** als Fläche des Körpers mit gewebten Scans (Poly Haven, CC0) und Hüllen (Weste, Schurz, Rock,
    Kopftuch, Ärmelwülste, Bund), alles getragen und geflickt (D578).
Alles wird in Cycles gebacken: Körperkarte, Kopfkarte, Hüllenkarte, Haaratlas. LOD: `_LOD1`-Netze in derselben Datei.

`--pruef` rendert Formprüfbilder (`BEWOHNER_ANSICHT=ganz,gesicht,hinterkopf,fuss`) in Cycles (CPU, wenige Proben) —
keine Look-Abnahme. `--auch-datei` schreibt im selben Backlauf die Datei.

Quellen liegen nicht im Repo: `.cache/cc0/menschen/` (siehe `menschenframe.py quellen`; LPS: `lps/`). Herkunft:
`assets/HERKUNFT.md` Abschnitt Menschen.
"""
import bpy, bmesh, sys, os, math, json, time
import numpy as np
from mathutils import Vector, Matrix, Quaternion

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bewohnerstoff as bs      # D594: Kleidung als simulierter Stoff

HIER = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HIER)
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
T0 = time.time()


def log(*a):
    print('BEWOHNERBAU %5.0fs' % (time.time() - T0), *a, flush=True)


def cache():
    """Nächstes `.cache/cc0` aufwärts — ein Worktree findet so den Cache des Haupt-Repos."""
    if os.environ.get('BRACHLAND_CC0'): return os.environ['BRACHLAND_CC0']
    p = REPO
    while True:
        k = os.path.join(p, '.cache', 'cc0')
        if os.path.isdir(k): return k
        if os.path.dirname(p) == p: raise SystemExit('kein .cache/cc0 gefunden')
        p = os.path.dirname(p)


SA = lambda *t: os.path.join(cache(), 'menschen', 'sysassets', *t)
LPS = lambda *t: os.path.join(cache(), 'menschen', 'lps', *t)
def SCAN(name, karte):
    o = os.path.join(cache(), 'menschen', name); fs = sorted(os.listdir(o))
    return os.path.join(o, next(f for f in fs if karte in f or (karte == 'diff' and 'albedo' in f)))

# ───────────────────────────── Budget ─────────────────────────────
# Je Bewohner (D577, D590, D594): LOD0 bis 16 000 Dreiecke, LOD1 bis 5 000 ab `lod1_ab` m. D594: Der Körper trägt nur
# noch, was sichtbar ist (Kopf, Hals, Hände, Unterarme/Waden je nach Kleid; bis `koerper` Dreiecke), die Kleidung ist
# eigenes Netz (bis `kleid_max`, sonst was übrig bleibt). Gebacken wird Körper 1024² (neu gepackt, nur Sichtbares),
# Kopf 2048², Kleid 2048² (aus dem feinen Stoff), Haaratlas 1024×512; in der Datei (`bewohnerpack.ts`) Körper 512²,
# Kopf 1024², Kleid 1024² Farbe/Normale, Rauheit je halbe Kante, Haar 1024×512 — Grafikspeicher wie D590 (A-67).
BUDGET = dict(lod0=16000, lod1=5000, koerper_px=1024, kopf_px=2048, huelle_px=2048, haar_px=512,
              koerper=5200, kleid_max=6500, lod1_koerper=1500, lod1_kleid=1900)

# ───────────────────────────── Figuren ─────────────────────────────
# Story-Bibel v2 beschreibt die Bewohner nicht; Alter, Arbeit und Kleidung sind Vorschlag (A-63 (2), D590) aus ihrer
# Rolle in `content/orte/` und den Quests. Kleidung: gewebt, getragen, geflickt (D578, Inntal Jahrzehnte nach dem Kollaps).
#   haut     — MakeHuman-Häute mit Gewicht (je Pixel gemischt)          race    — Herkunftsmischung der Makroform
#   mischung — (Saat, Anzahl, Stärke) gesäte Gesichts-/Asymmetrieziele  lps     — Stärke der Scan-Poren/-Falten
#   falten   — Altersfalten (Mittelband des Scans, Stirn)               wetter  — Sonne/Wind im Gesicht und an den Händen
#   adern    — sichtbare Äderchen (Schläfen, Lider, Handrücken)          schmutz — ('russ'|'staub'|'erde', Stärke)
STOFFE = dict(leinen='rough_linen', loden='caban', wolle='poly_wool_herringbone', strick='wool_boucle', leder='brown_leather',
              rindleder='fabric_leather_02', rupfen='hessian_380')

FIGUREN = {
    # Der Wirt (Musterfigur, D577): Mitte fünfzig, schwer, breites Gesicht, kurzes graumeliertes Haar mit Geheimratsecken,
    # kurzer Vollbart. Leinenhemd mit aufgekrempelten Ärmeln, Lodenweste, Wollhose, blauer Schurz, Lederschuhe.
    'wirt': dict(
        koerper='m', race={'caucasian': 0.8, 'asian': 0.1, 'african': 0.1},
        makro={'gender': 1.0, 'age': 0.72, 'muscle': 0.5, 'weight': 0.92, 'proportions': 0.5, 'height': 0.5},
        ziele={'head-round': 0.45, 'head-age-incr': 0.55, 'chin-bones-incr': 0.3, 'forehead-nubian-incr': 0.3, 'nose-width1-incr': 0.45,
               'nose-scale-horiz-incr': 0.25, 'nose-hump-incr': 0.25, 'nose-volume-incr': 0.3, 'nose-point-down': 0.3,
               '*cheek-volume-incr': 0.45, 'chin-width-incr': 0.45, '*eye-bag-incr': 0.6, 'neck-double-incr': 0.45,
               'mouth-angles-down': 0.25, 'eyebrows-trans-down': 0.35, 'eyebrows-left-down': 0.25, 'eyebrows-right-down': 0.45,
               'eye-left-slit': 0.15, 'eye-right-slit': 0.3, 'mouth-scale-horiz-incr': 0.15, 'mouth-lowerlip-volume-incr': 0.2,
               'chin-height-incr': 0.35, 'nose-scale-vert-incr': 0.3},
        mischung=(590, 12, 0.4),
        haut=[('middleage_caucasian_male', 0.55), ('old_caucasian_male', 0.3), ('middleage_asian_male', 0.15)], hautton=(0.95, 0.82, 0.76),
        lps=1.0, falten=0.6, wetter=0.35, adern=0.5, schmutz=None, stoppeln=0.0,
        augen='brownlight', braue='eyebrow001',
        haar=dict(art='kurz', farbe=(0.30, 0.28, 0.26), grau=0.55, laenge=0.045, dichte=1.0, ecken=0.7, stirn=0.55),
        bart=dict(farbe=(0.32, 0.29, 0.27), grau=0.6, laenge=0.016, dichte=1.0),
        kleid=dict(oben=('leinen', (0.66, 0.62, 0.53)), aermel=0.55, unten='hose', hose=('wolle', (0.22, 0.19, 0.16)),
                   schuh=(0.13, 0.08, 0.05), weste=('loden', (0.20, 0.23, 0.18)),
                   schurz=dict(stoff='leinen', farbe=(0.19, 0.25, 0.36), bis='knie', breite=0.36),
                   # D578: Hemd, Weste und Hose aus dem Bestand von vor dem Kollaps, geflickt mit dem, was es gibt
                   flicken_weste=(0.045, 0.115, -0.03, 0.05), flicken_farbe=(0.31, 0.24, 0.16),
                   flicken_aermel=(0.09, 0.075), flicken_aermel_farbe=(0.50, 0.47, 0.40)),
    ),
    # Die Alte am Zaun: Ende siebzig, hager, hat den Kollaps als junge Frau erlebt. Schwarzes Kopftuch im Nacken gebunden (wie es ältere Bäuerinnen im Oberland trugen), Wollrock,
    # braune Strickjacke von früher (mehrfach gestopft), Wollstrümpfe, Lederschuhe. Tiefe Falten, Altersflecken, Adern.
    'alte': dict(
        koerper='w', race={'caucasian': 0.75, 'asian': 0.05, 'african': 0.2},
        makro={'gender': 0.0, 'age': 0.95, 'muscle': 0.3, 'weight': 0.35, 'proportions': 0.45, 'height': 0.3},
        ziele={'head-age-incr': 0.9, 'head-oval': 0.5, 'head-scale-horiz-decr': 0.5, 'chin-width-decr': 0.55, 'chin-bones-decr': 0.4,
               'forehead-nubian-decr': 0.3, 'nose-hump-incr': 0.35, 'nose-point-down': 0.4, 'nose-scale-vert-incr': 0.25,
               'nose-scale-horiz-decr': 0.3, '*cheek-volume-decr': 0.6, '*cheek-bones-incr': 0.4, 'mouth-angles-down': 0.45,
               'mouth-scale-horiz-decr': 0.35, 'mouth-lowerlip-volume-decr': 0.4, 'mouth-upperlip-volume-decr': 0.4, '*eye-bag-incr': 0.5,
               'chin-prominent-incr': 0.3, 'neck-scale-horiz-decr': 0.3, 'chin-height-decr': 0.3},
        mischung=(5901, 12, 0.4),
        haut=[('old_caucasian_female', 0.6), ('old_african_female', 0.15), ('middleage_caucasian_female', 0.25)], hautton=(0.97, 0.86, 0.80),
        lps=1.0, falten=1.0, wetter=0.45, adern=0.8, schmutz=None, stoppeln=0.0,
        augen='lightblue', braue='eyebrow011',
        haar=dict(art='tuch', farbe=(0.75, 0.73, 0.70), grau=1.0, laenge=0.03, dichte=0.6, ecken=0.1, stirn=0.5),
        bart=None,
        kleid=dict(oben=('strick', (0.22, 0.21, 0.16)), aermel=1.0, unten='rock', hose=('wolle', (0.16, 0.14, 0.13)),
                   rock=dict(stoff='wolle', farbe=(0.18, 0.17, 0.20), bis='wade', weite=0.05), schuh=(0.10, 0.07, 0.05),
                   tuch=dict(stoff='leinen', farbe=(0.09, 0.085, 0.085)),
                   flicken_aermel=(0.07, 0.06), flicken_aermel_farbe=(0.40, 0.35, 0.28)),
    ),
    # Der Bursche: um die zwanzig, nach dem Kollaps geboren, sehnig, Laufbursche des Dorfs. Leinenhemd mit aufgekrempelten
    # Ärmeln, umgenähte Arbeitshose aus dem Bestand (Rupfen geflickt), Lederschuhe. Sommersprossen, Sonnenbrand auf der Nase.
    'bursche': dict(
        koerper='m', race={'caucasian': 0.7, 'asian': 0.2, 'african': 0.1},
        makro={'gender': 1.0, 'age': 0.42, 'muscle': 0.62, 'weight': 0.4, 'proportions': 0.55, 'height': 0.6},
        ziele={'head-invertedtriangular': 0.6, 'head-scale-vert-incr': 0.3, 'chin-prominent-incr': 0.35, 'chin-width-decr': 0.0,
               'nose-scale-vert-incr': 0.35, 'nose-point-up': 0.45, '*cheek-bones-incr': 0.4, 'mouth-upperlip-volume-incr': 0.2,
               'mouth-scale-horiz-decr': 0.2, 'eyebrows-trans-up': 0.15, '*ear-flap-incr': 0.4, 'mouth-scale-vert-incr': 0.25,
               'chin-height-incr': 0.25, 'head-scale-horiz-incr': 0.25, 'chin-width-incr': 0.3, '*eye-trans-out': 0.4},
        mischung=(5902, 12, 0.4),
        haut=[('young_caucasian_male', 0.5), ('young_asian_male', 0.25), ('young_caucasian_male2', 0.25)], hautton=(0.96, 0.84, 0.76),
        lps=0.55, falten=0.0, wetter=0.6, sommersprossen=0.6, adern=0.15, schmutz=('erde', 0.3), stoppeln=0.15,
        augen='bluegreen', braue='eyebrow006',
        haar=dict(art='kurz', farbe=(0.36, 0.25, 0.16), grau=0.0, laenge=0.06, dichte=1.2, ecken=0.0, stirn=0.35, wirr=0.6),
        bart=None,
        kleid=dict(oben=('leinen', (0.70, 0.66, 0.56)), aermel=0.5, unten='hose', hose=('rupfen', (0.33, 0.28, 0.20)),
                   schuh=(0.16, 0.10, 0.06), flicken_aermel=(0.08, 0.07), flicken_aermel_farbe=(0.42, 0.38, 0.30)),
    ),
    # Der Förster: Mitte vierzig, draussen bei jedem Wetter, wettergegerbt. Lodenjacke (grün, lange Ärmel), Wollhose,
    # Lederschuhe; dunkler Vollbart, kurzes Haar.
    'foerster': dict(
        koerper='m', race={'caucasian': 0.85, 'asian': 0.0, 'african': 0.15},
        makro={'gender': 1.0, 'age': 0.6, 'muscle': 0.65, 'weight': 0.55, 'proportions': 0.5, 'height': 0.65},
        ziele={'head-rectangular': 0.4, 'head-scale-vert-incr': 0.6, 'nose-hump-incr': 0.7, 'nose-scale-vert-incr': 0.6,
               'chin-prominent-incr': 0.5, 'chin-width-incr': 0.7, 'forehead-nubian-incr': 0.45, 'eyebrows-trans-down': 0.4,
               '*cheek-volume-decr': 0.4, '*cheek-bones-incr': 0.45, 'mouth-scale-horiz-decr': 0.3, 'chin-bones-incr': 0.5,
               'head-scale-horiz-incr': 0.4, 'chin-height-incr': 0.9, 'nose-scale-horiz-incr': 0.3, '*eye-trans-in': 0.5,
               'nose-volume-incr': 0.3},
        mischung=(5903, 12, 0.4),
        haut=[('middleage_caucasian_male', 0.5), ('middleage_african_male', 0.12), ('young_caucasian_male2', 0.38)], hautton=(0.92, 0.78, 0.68),
        lps=1.0, falten=0.55, wetter=0.85, adern=0.35, schmutz=('erde', 0.25), stoppeln=0.0,
        augen='brown', braue='eyebrow010',
        haar=dict(art='kurz', farbe=(0.17, 0.12, 0.09), grau=0.15, laenge=0.04, dichte=1.0, ecken=0.35, stirn=0.45),
        bart=dict(farbe=(0.18, 0.12, 0.08), grau=0.15, laenge=0.03, dichte=1.2),
        kleid=dict(oben=('loden', (0.22, 0.27, 0.19)), aermel=0.95, unten='hose', hose=('wolle', (0.24, 0.21, 0.17)),
                   schuh=(0.11, 0.07, 0.04), flicken_aermel=(0.08, 0.06), flicken_aermel_farbe=(0.30, 0.26, 0.18)),
    ),
    # Die Magd vom Unterhof: Ende zwanzig, kräftig, arbeitet im Stall und auf dem Feld. Leinenkittel, dunkler Rock,
    # Schürze aus Rupfen, Haar zurückgebunden (Knoten), Holzschuhe. Rote Wangen (Wind, Arbeit).
    'magd': dict(
        koerper='w', race={'caucasian': 0.65, 'asian': 0.15, 'african': 0.2},
        makro={'gender': 0.0, 'age': 0.48, 'muscle': 0.6, 'weight': 0.6, 'proportions': 0.5, 'height': 0.5},
        ziele={'head-round': 0.2, 'chin-width-decr': 0.45, 'chin-height-decr': 0.6, 'nose-scale-horiz-decr': 0.4,
               'nose-scale-vert-decr': 0.45, 'nose-point-up': 0.5, '*cheek-volume-incr': 0.25, 'mouth-scale-horiz-decr': 0.55,
               'mouth-upperlip-volume-incr': 0.45, 'mouth-lowerlip-volume-incr': 0.35, 'eyebrows-trans-up': 0.25,
               'forehead-nubian-decr': 0.4, '*eye-scale-incr': 0.25, 'neck-scale-horiz-decr': 0.3, 'head-scale-horiz-decr': 0.35,
               '*eye-trans-in': 0.35},
        mischung=(5904, 12, 0.4),
        haut=[('young_caucasian_female', 0.45), ('young_african_female', 0.2), ('young_caucasian_female2', 0.35)], hautton=(0.95, 0.82, 0.74),
        lps=0.6, falten=0.1, wetter=0.5, sommersprossen=0.25, adern=0.2, schmutz=('erde', 0.35), stoppeln=0.0,
        augen='brownlight', braue='eyebrow007',
        haar=dict(art='knoten', farbe=(0.23, 0.17, 0.13), grau=0.0, laenge=0.05, dichte=1.1, ecken=0.0, stirn=0.45),
        bart=None,
        kleid=dict(oben=('leinen', (0.62, 0.58, 0.49)), aermel=0.6, unten='rock', hose=('wolle', (0.20, 0.17, 0.14)),
                   rock=dict(stoff='wolle', farbe=(0.27, 0.22, 0.17), bis='wade', weite=0.05), schuh=(0.42, 0.31, 0.19),
                   schurz=dict(stoff='rupfen', farbe=(0.45, 0.40, 0.31), bis='knie', breite=0.40)),
    ),
    # Die Schmiedin (Werkfrau): um die vierzig, kräftige Arme, kurzes Haar (Funken). Arbeitshemd aus dem Bestand, Lodenhose,
    # Lederschurz mit Latz, Russ im Gesicht und an den Händen, Brandnarben als Rötung an den Unterarmen.
    'werkfrau': dict(
        koerper='w', race={'caucasian': 0.6, 'asian': 0.25, 'african': 0.15},
        makro={'gender': 0.0, 'age': 0.6, 'muscle': 0.75, 'weight': 0.55, 'proportions': 0.5, 'height': 0.6},
        ziele={'head-diamond': 0.3, 'head-scale-vert-incr': 0.45, 'chin-width-decr': 0.25, 'chin-prominent-incr': 0.25,
               'nose-hump-incr': 0.5, 'nose-scale-horiz-decr': 0.35, 'nose-scale-vert-incr': 0.5, '*cheek-bones-incr': 0.5,
               '*cheek-volume-decr': 0.3, 'mouth-scale-horiz-decr': 0.1, 'mouth-upperlip-volume-incr': 0.2, 'eyebrows-trans-up': 0.2,
               'forehead-nubian-decr': 0.35, 'neck-scale-horiz-decr': 0.15, 'chin-height-decr': 0.0, 'head-oval': 0.35,
               '*eye-trans-in': 0.25},
        mischung=(5905, 12, 0.4),
        haut=[('middleage_caucasian_female', 0.5), ('middleage_asian_female', 0.3), ('middleage_african_female', 0.2)], hautton=(0.93, 0.80, 0.71),
        lps=0.85, falten=0.4, wetter=0.4, adern=0.4, schmutz=('russ', 0.6), stoppeln=0.0,
        augen='brown', braue='eyebrow009',
        haar=dict(art='kurz', farbe=(0.14, 0.11, 0.09), grau=0.1, laenge=0.035, dichte=1.1, ecken=0.1, stirn=0.5, wirr=0.3),
        bart=None,
        kleid=dict(oben=('leinen', (0.42, 0.40, 0.36)), aermel=0.5, unten='hose', hose=('loden', (0.19, 0.18, 0.17)),
                   schuh=(0.09, 0.06, 0.04),
                   schurz=dict(stoff='rindleder', farbe=(0.30, 0.20, 0.12), bis='knie', breite=0.40, latz=True)),
    ),
    # Tremmel, die Bäuerin vom Hof: Anfang sechzig, Hofbesitzerin, gerader Rücken. Leinenbluse, dunkles Mieder (Weste),
    # Wollrock, Schürze, Kopftuch aus Leinen, mit Waid blau gefärbt (wie der Schurz des Wirts); graues Haar darunter. Wettergegerbt.
    'baeuerin': dict(
        koerper='w', race={'caucasian': 0.85, 'asian': 0.1, 'african': 0.05},
        makro={'gender': 0.0, 'age': 0.8, 'muscle': 0.5, 'weight': 0.6, 'proportions': 0.5, 'height': 0.45},
        ziele={'head-age-incr': 0.6, 'head-rectangular': 0.3, 'head-scale-horiz-decr': 0.3, 'chin-width-decr': 0.3, 'nose-point-down': 0.0,
               'nose-scale-horiz-decr': 0.3, 'mouth-scale-horiz-decr': 0.35, 'mouth-angles-down': 0.3, '*eye-bag-incr': 0.35,
               'forehead-nubian-decr': 0.3, 'eyebrows-trans-down': 0.2, 'chin-height-decr': 0.2, 'nose-scale-vert-decr': 0.35,
               'mouth-upperlip-volume-incr': 0.3, 'head-scale-vert-decr': 0.3, 'nose-point-up': 0.25, '*cheek-bones-incr': 0.3,
               '*eye-trans-out': 0.5},
        mischung=(5906, 12, 0.4),
        haut=[('old_caucasian_female', 0.4), ('middleage_caucasian_female', 0.4), ('old_asian_female', 0.2)], hautton=(0.93, 0.80, 0.72),
        lps=1.0, falten=0.8, wetter=0.75, adern=0.55, schmutz=('erde', 0.3), stoppeln=0.0,
        augen='lightblue', braue='eyebrow012',
        haar=dict(art='tuch', farbe=(0.55, 0.52, 0.49), grau=0.8, laenge=0.03, dichte=0.6, ecken=0.0, stirn=0.5),
        bart=None,
        kleid=dict(oben=('leinen', (0.68, 0.64, 0.56)), aermel=0.6, unten='rock', hose=('wolle', (0.15, 0.13, 0.12)),
                   rock=dict(stoff='wolle', farbe=(0.16, 0.18, 0.22), bis='wade', weite=0.06), schuh=(0.10, 0.07, 0.05),
                   weste=('loden', (0.14, 0.13, 0.12)), tuch=dict(stoff='leinen', farbe=(0.11, 0.15, 0.27)),
                   schurz=dict(stoff='leinen', farbe=(0.36, 0.38, 0.42), bis='knie', breite=0.40)),
    ),
    # Der Wart vom Bruch (Arbeiter): Anfang fünfzig, schwere Hände, Steinstaub in Haut und Haar. Arbeitsjacke aus dem Bestand
    # (verblichen blaugrau, Ärmel lang), Wollhose, Lederschuhe; Stoppeln, kurzes ergrautes Haar, Stirnglatze.
    'arbeiter': dict(
        koerper='m', race={'caucasian': 0.7, 'asian': 0.05, 'african': 0.25},
        makro={'gender': 1.0, 'age': 0.68, 'muscle': 0.75, 'weight': 0.65, 'proportions': 0.5, 'height': 0.55},
        ziele={'head-square': 0.55, 'head-scale-vert-decr': 0.45, 'chin-width-incr': 0.45, 'chin-bones-incr': 0.45,
               'chin-prognathism-incr': 0.25, 'nose-width2-incr': 0.4, 'nose-flaring-incr': 0.35, 'nose-scale-vert-decr': 0.4,
               'forehead-nubian-incr': 0.5, 'eyebrows-trans-down': 0.45, '*eye-bag-incr': 0.4, 'neck-scale-horiz-incr': 0.45,
               'mouth-scale-horiz-incr': 0.35, '*ear-lobe-incr': 0.3, 'chin-height-incr': 0.45},
        mischung=(5907, 12, 0.4),
        haut=[('middleage_caucasian_male', 0.45), ('old_african_male', 0.2), ('old_caucasian_male', 0.35)], hautton=(0.92, 0.80, 0.72),
        lps=1.0, falten=0.75, wetter=0.6, adern=0.6, schmutz=('staub', 0.55), stoppeln=0.75,
        augen='grey', braue='eyebrow004',
        haar=dict(art='kurz', farbe=(0.40, 0.38, 0.36), grau=0.8, laenge=0.025, dichte=0.7, ecken=1.0, stirn=0.85),
        bart=None,
        kleid=dict(oben=('wolle', (0.30, 0.34, 0.40)), aermel=0.9, unten='hose', hose=('loden', (0.22, 0.21, 0.19)),
                   schuh=(0.12, 0.09, 0.06), flicken_aermel=(0.09, 0.07), flicken_aermel_farbe=(0.36, 0.30, 0.22)),
    ),
}

# ───────────────────────────── Grundlagen ─────────────────────────────


def leeren():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def aktiv(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o


def koord(o):
    co = np.zeros(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', co)
    return co.reshape(-1, 3).astype(np.float64)


def setze_koord(o, co):
    o.data.vertices.foreach_set('co', np.asarray(co, np.float32).ravel()); o.data.update()


def normalen(o):
    n = np.zeros(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('normal', n)
    return n.reshape(-1, 3).astype(np.float64)


def gewichte(o, name):
    """Gewicht jedes Vertex in Gruppe `name` (0, wenn nicht drin)."""
    w = np.zeros(len(o.data.vertices))
    if name not in o.vertex_groups: return w
    gi = o.vertex_groups[name].index
    for v in o.data.vertices:
        for g in v.groups:
            if g.group == gi: w[v.index] = g.weight
    return w


def held_skelett(koerper):
    """Das Spielskelett aus der leichten Gestalt — dieselbe Ruhelage, auf die `held-clips.glb` passt."""
    bpy.ops.import_scene.gltf(filepath=os.path.join(REPO, 'public', 'figuren', 'held', '%s-bauer-leicht.glb' % koerper))
    arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
    for o in list(bpy.context.scene.objects):
        if o is not arm and o.type != 'ARMATURE': bpy.data.objects.remove(o, do_unlink=True)
    arm.animation_data_clear()
    for pb in arm.pose.bones: pb.matrix_basis = Matrix(); pb.custom_shape = None
    for o in list(bpy.data.objects):
        if o.type == 'MESH': bpy.data.objects.remove(o, do_unlink=True)      # Knochenform des Importers (Icosphere)
    bpy.context.view_layer.update()
    return arm


def mpfb():
    import addon_utils
    if not addon_utils.enable('bl_ext.user_default.mpfb', default_set=True, persistent=True):
        raise SystemExit('MPFB fehlt — siehe Kopf von tools/menschenframe.py (extension install-file)')
    from bl_ext.user_default.mpfb.services.humanservice import HumanService
    from bl_ext.user_default.mpfb.services.targetservice import TargetService
    return HumanService, TargetService


def mhclo(art, name):
    o = SA(art, name)
    if not os.path.isdir(o): o = SA(art, sorted(os.listdir(SA(art)))[0])
    return os.path.join(o, next(f for f in sorted(os.listdir(o)) if f.endswith('.mhclo')))


# Gesichtsziele, aus denen `mischung` sät (Ordner der MPFB-Ziele) — jede Figur bekommt so eine eigene Mischung
MISCH_ORDNER = ('cheek', 'chin', 'eyes', 'forehead', 'mouth', 'nose', 'head', 'asym', 'ears', 'eyebrows')


def gesaete_ziele(wurzel, saat, anzahl, staerke):
    """`anzahl` Ziele aus `MISCH_ORDNER`, je eins aus einem Paar `-incr/-decr` (oder `-l/-r`), Gewicht bis `staerke`."""
    rs = np.random.RandomState(saat); alle = []
    for o in MISCH_ORDNER:
        d = os.path.join(wurzel, o)
        if os.path.isdir(d): alle += sorted(os.path.join(d, f) for f in os.listdir(d) if f.endswith('.target.gz') and 'measure' not in f)
    wahl = rs.choice(len(alle), size=min(anzahl, len(alle)), replace=False)
    return [(alle[i], float(staerke * (0.35 + 0.65 * rs.rand()))) for i in wahl]


def makehuman(F):
    """MakeHuman-Grundnetz mit Makro- und Gesichtszielen, Rig `game_engine`, Augen, Brauen, Wimpern (keine Zähne:
    der Mund bleibt zu, und kein Clip öffnet ihn)."""
    HS, TS = mpfb()
    m = TS.get_default_macro_info_dict(); m.update(F['makro'])
    m['race'] = dict(F.get('race', {'asian': 0.0, 'caucasian': 1.0, 'african': 0.0}))
    b = HS.create_human(mask_helpers=False, detailed_helpers=True, extra_vertex_groups=True, feet_on_ground=True, scale=0.1, macro_detail_dict=m)
    wurzel = os.path.join(os.path.dirname(sys.modules[HS.__module__].__file__), '..', 'data', 'targets')
    geladen = []
    for z, w in F['ziele'].items():
        for seite in (('l-', 'r-') if z.startswith('*') else ('',)):
            n = seite + z.lstrip('*')
            treffer = sorted((os.path.join(d, n + '.target.gz') for d, _, fs in os.walk(wurzel) if n + '.target.gz' in fs), key=lambda q: 'caucasian' not in q)
            if not treffer: log('Ziel fehlt:', n); continue
            TS.load_target(b, treffer[0], weight=w); geladen.append(n)
    if F.get('mischung'):
        for pfad, w in gesaete_ziele(wurzel, *F['mischung']):
            try:
                TS.load_target(b, pfad, weight=w); geladen.append('%s:%.2f' % (os.path.basename(pfad)[:-10], w))
            except Exception as e:      # ein Ziel, das MPFB nicht laden kann, fällt aus der Mischung
                log('Mischziel übersprungen', pfad, e)
    log('Gesichtsziele (%d):' % len(geladen), ' '.join(geladen))
    TS.bake_targets(b)
    HS.add_builtin_rig(b, 'game_engine', import_weights=True)
    rig = b.parent
    teile = {}
    for art, n, typ in (('eyes', 'low-poly', 'Eyes'), ('eyebrows', F['braue'], 'Eyebrows'), ('eyelashes', 'eyelashes01', 'Eyelashes')):
        vor = set(bpy.data.objects)
        HS.add_mhclo_asset(mhclo(art, n), b, asset_type=typ, subdiv_levels=0, material_type='MAKESKIN')
        teile[art] = next(o for o in bpy.data.objects if o not in vor and o.type == 'MESH')
    log('MakeHuman: %d Vertices, Teile %s' % (len(b.data.vertices), {k: len(o.data.vertices) for k, o in teile.items()}))
    return b, rig, teile


NAMEN = {'head': 'Head', 'Root': 'root'}
# Knochen, deren Richtung die Figur aus der T-Pose des Spielskeletts übernimmt (Arme, Hände, Finger, Beine, Füsse).
# Rumpf, Hals und Kopf behalten die Haltung des MakeHuman-Körpers — die Clips drehen sie relativ dazu.
AUSRICHTEN = ('clavicle_', 'upperarm_', 'lowerarm_', 'hand_', 'index_', 'middle_', 'ring_', 'pinky_', 'thumb_', 'thigh_', 'calf_', 'foot_', 'ball_')


def anpassen(b, rig, teile, arm):
    """MakeHuman-Körper und Spielskelett zusammenbringen, ohne Clips oder Laufzeit anzufassen (D577).

    Die Clips (`held-clips.glb`) tragen nur Drehungen je Knochen und die Verschiebung des Beckens. Also muss das neue
    Skelett **dieselben Ruhedrehungen** haben wie das Spielskelett und das Becken an derselben Stelle; wo die übrigen
    Gelenke sitzen, darf die Figur selbst bestimmen:
      1. MakeHuman auf Beckenhöhe des Spielskeletts skaliert (Sohlen bleiben auf null), umgedreht (+Y vorn), Becken auf Becken;
      2. Arme, Hände, Finger, Beine, Füsse in die Richtungen der T-Pose gedreht und diese Pose ins Netz geschrieben;
      3. im Spielskelett jeden Knochen auf das Gelenk des MakeHuman-Körpers verschoben — Richtung und Rollwinkel bleiben.
    """
    bpy.context.view_layer.update()
    W = lambda a, n, ende=False: a.matrix_world @ (a.data.bones[n].tail_local if ende else a.data.bones[n].head_local)
    hb, mb = W(arm, 'pelvis'), W(rig, 'pelvis')
    s = hb.z / mb.z
    rig.matrix_world = Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Scale(s, 4) @ rig.matrix_world
    bpy.context.view_layer.update()
    mb = W(rig, 'pelvis')
    rig.matrix_world = Matrix.Translation((hb.x - mb.x, hb.y - mb.y, 0)) @ rig.matrix_world
    bpy.context.view_layer.update()
    log('Massstab %.3f, Kopfknochen bis %.2f m' % (s, W(rig, 'head', True).z))
    for pb in rig.pose.bones: pb.rotation_mode = 'QUATERNION'
    reihe = []
    def lauf(bo):
        reihe.append(bo)
        for c in bo.children: lauf(c)
    for bo in rig.data.bones:
        if bo.parent is None: lauf(bo)
    gelenk = {}
    for bo in reihe:
        hn = NAMEN.get(bo.name, bo.name)
        pb = rig.pose.bones[bo.name]
        M = rig.matrix_world @ pb.matrix
        if hn in arm.data.bones and hn.startswith(AUSRICHTEN):
            d = (W(arm, hn, True) - W(arm, hn)).normalized()
            kopf = M.translation.copy(); ey = M.to_3x3().col[1].normalized()
            R = ey.rotation_difference(d).to_matrix().to_4x4()
            pb.matrix = rig.matrix_world.inverted() @ (Matrix.Translation(kopf) @ R @ Matrix.Translation(-kopf) @ M)
            bpy.context.view_layer.update()
        gelenk[hn] = (rig.matrix_world @ pb.matrix).translation.copy()
    for o in [b] + list(teile.values()):
        mod = next((m for m in o.modifiers if m.type == 'ARMATURE'), None)
        aktiv(o)
        for m in list(o.modifiers):
            if m is not mod and m.type != 'ARMATURE': bpy.ops.object.modifier_apply(modifier=m.name)
        if mod: bpy.ops.object.modifier_apply(modifier=mod.name)
        else: log('ohne Armatur-Modifier:', o.name)
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.data.objects.remove(rig, do_unlink=True)
    for o in [b] + list(teile.values()):
        for alt, neu_ in NAMEN.items():
            if alt in o.vertex_groups: o.vertex_groups[alt].name = neu_
    aktiv(arm); bpy.ops.object.mode_set(mode='EDIT')
    inv = arm.matrix_world.inverted().to_3x3()
    eb = arm.data.edit_bones
    alt = {e.name: (e.head.copy(), e.tail.copy()) for e in eb}
    for e in eb: e.use_connect = False
    versatz = {}
    for e in eb:
        if e.name in ('root', 'pelvis'): versatz[e.name] = Vector(); continue
        if e.name in gelenk: versatz[e.name] = inv @ (gelenk[e.name] - (arm.matrix_world @ alt[e.name][0]))
    for e in eb:
        if e.name in versatz: v = versatz[e.name]
        else: v = versatz.get(e.parent.name, Vector())     # Blattknochen (Kuppe, Zehenspitze) wandern mit dem Elternknochen
        e.head, e.tail = alt[e.name][0] + v, alt[e.name][1] + v
    bpy.ops.object.mode_set(mode='OBJECT')
    gross = max(abs(x.length) for x in versatz.values())
    log('Skelett angepasst, grösster Versatz %.3f m' % gross)


def binde(o, arm):
    """Netz (Welt = Ruhelage des Spielskeletts) ans Spielskelett hängen."""
    for m in list(o.modifiers):
        if m.type == 'ARMATURE': o.modifiers.remove(m)
    mw = o.matrix_world.copy(); o.parent = arm; o.matrix_parent_inverse = arm.matrix_world.inverted(); o.matrix_world = mw
    m = o.modifiers.new('Skelett', 'ARMATURE'); m.object = arm
    for g in list(o.vertex_groups):
        if g.name not in arm.data.bones: o.vertex_groups.remove(g)


def haenge(o, arm):
    o.parent = arm; o.matrix_parent_inverse = arm.matrix_world.inverted()
    mo = o.modifiers.new('Skelett', 'ARMATURE'); mo.object = arm


def nur_koerper(b):
    """Helfergeometrie und Gelenkwürfel weg — nur die Haut bleibt."""
    w = gewichte(b, 'body')
    bm = bmesh.new(); bm.from_mesh(b.data); bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if w[v.index] < 0.5], context='VERTS')
    bm.to_mesh(b.data); bm.free(); b.data.update()


# ───────────────────────────── Netzwerkzeuge ─────────────────────────────


def nachbarn(o):
    n = len(o.data.vertices); e = np.zeros(len(o.data.edges) * 2, np.int64); o.data.edges.foreach_get('vertices', e); e = e.reshape(-1, 2)
    nb = [[] for _ in range(n)]
    for a, b_ in e: nb[a].append(b_); nb[b_].append(a)
    return [np.array(x, np.int64) for x in nb]


def glaette_feld(f, nb, schritte, maske=None):
    f = f.astype(np.float64).copy()
    for _ in range(schritte):
        g = np.array([f[x].mean() if len(x) else f[i] for i, x in enumerate(nb)])
        f = g if maske is None else np.where(maske, g, f)
    return f


def glaette_ort(co, nb, schritte, faktor, maske):
    co = co.copy(); idx = np.where(maske)[0]
    for _ in range(schritte):
        mitte = np.array([co[nb[i]].mean(0) if len(nb[i]) else co[i] for i in idx])
        co[idx] += (mitte - co[idx]) * faktor
    return co


def attribut(o, name, werte, art='FLOAT'):
    if name in o.data.attributes: o.data.attributes.remove(o.data.attributes[name])
    a = o.data.attributes.new(name, art, 'POINT'); a.data.foreach_set('value', np.asarray(werte, np.float32).ravel())


def lies_attribut(o, name):
    w = np.zeros(len(o.data.vertices), np.float32); o.data.attributes[name].data.foreach_get('value', w)
    return w.astype(np.float64)


def gelenke(arm):
    bpy.context.view_layer.update()
    G = {}
    for bo in arm.data.bones:
        G[bo.name] = np.array(arm.matrix_world @ bo.head_local); G[bo.name + '.ende'] = np.array(arm.matrix_world @ bo.tail_local)
    return G


def dominanz(o):
    namen = {vg.index: vg.name for vg in o.vertex_groups}
    return np.array([max(((g.weight, namen[g.group]) for g in v.groups if g.group in namen and not namen[g.group].startswith(('joint', 'helper', 'body', 'Helper', 'Joint', 'Left', 'Right', 'Mid', 'scalp', 'lips', 'ears', 'nipple', 'finger', 'toe', 'genital'))), default=(0, ''))[1]
                     for v in o.data.vertices])


def netz(name, verts, faces, uv=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces]); me.update()
    me.shade_smooth()          # Kappe, Karten, Hornhaut: weich schattiert (flach gäbe Facetten im Glanz)
    if uv is not None:
        l = me.uv_layers.new(name='UVMap')
        idx = np.zeros(len(me.loops), np.int64); me.loops.foreach_get('vertex_index', idx)
        l.data.foreach_set('uv', np.asarray(uv, np.float32)[idx].ravel())
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    return o


def gewichte_uebertragen(ziel, quelle, maske_quelle=None):
    """Gewichte je Vertex vom nächsten Vertex der Quelle (Kleidungsteile, Haar)."""
    from mathutils.kdtree import KDTree
    co = koord(quelle); idx = np.arange(len(co)) if maske_quelle is None else np.where(maske_quelle)[0]
    kd = KDTree(len(idx))
    for j, i in enumerate(idx): kd.insert(Vector(co[i]), int(i))
    kd.balance()
    for g in list(ziel.vertex_groups): ziel.vertex_groups.remove(g)
    gruppen = {vg.index: vg.name for vg in quelle.vertex_groups}
    for n in gruppen.values(): ziel.vertex_groups.new(name=n)
    for v in ziel.data.vertices:
        _, i, _ = kd.find(ziel.matrix_world @ v.co)
        for g in quelle.data.vertices[i].groups:
            if g.weight > 0.001: ziel.vertex_groups[gruppen[g.group]].add([v.index], g.weight, 'REPLACE')


def bvh_aus(o, maske=None):
    """BVH der Fläche (optional nur Flächen, deren Vertices alle in `maske` liegen)."""
    from mathutils.bvhtree import BVHTree
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
    if maske is not None:
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if not all(maske[v.index] for v in f.verts)], context='FACES_ONLY')
    bm.transform(o.matrix_world)
    t = BVHTree.FromBMesh(bm); bm.free()
    return t


# ───────────────────────────── Zonen am Körper ─────────────────────────────

ARMKNOCHEN = ('upperarm_', 'lowerarm_', 'hand_', 'index_', 'middle_', 'ring_', 'pinky_', 'thumb_')
HANDKNOCHEN = ('hand_', 'index_', 'middle_', 'ring_', 'pinky_', 'thumb_')


def zonen(F, b, teile, G):
    """Zonen und Merkmale aus der Ruhelage (T-Pose des Spielskeletts), vor dem Binden. Ergebnis als Attribute am Körper."""
    co = koord(b); n = len(co); dom = dominanz(b); K = F['kleid']
    kopf = np.isin(dom, ['head', 'Head', 'neck_01'])
    nur_kopf = np.isin(dom, ['head', 'Head'])
    armv = np.array([d.startswith(ARMKNOCHEN) for d in dom])
    handv = np.array([d.startswith(HANDKNOCHEN) for d in dom])
    ax = np.abs(co[:, 0])
    el, wr = abs(G['lowerarm_l'][0]), abs(G['hand_l'][0])
    hals = G['neck_01'][2]; taille = G['pelvis'][2] + 0.11; knoechel = G['foot_l'][2] + 0.035
    hals_y = G['neck_01'][1]
    aermel_ende = el + K['aermel'] * (wr - el) - (0.01 if K['aermel'] >= 0.95 else 0)
    haut = (co[:, 2] > hals + 0.012) | (armv & (ax > aermel_ende))
    haut |= (co[:, 1] > hals_y) & (co[:, 2] > hals - 0.085 + 1.5 * np.abs(co[:, 0]))       # offener Kragen vorn
    schuh = ~haut & (co[:, 2] < knoechel)
    hose = ~haut & ~schuh & (co[:, 2] < taille) & ~armv
    hemd = ~haut & ~schuh & ~hose
    # Gesichtsmerkmale
    augen = koord(teile['eyes']); al, ar = augen[augen[:, 0] < 0].mean(0), augen[augen[:, 0] >= 0].mean(0)
    al_ = augen[augen[:, 0] < 0]; auge_r = float((al_[:, 0].max() - al_[:, 0].min()) / 2)
    al = (al_.min(0) + al_.max(0)) / 2; ar_ = augen[augen[:, 0] >= 0]; ar = (ar_.min(0) + ar_.max(0)) / 2
    al[1] = al_[:, 1].max() - auge_r; ar[1] = ar_[:, 1].max() - auge_r       # Mitte hinter dem Scheitel der Hornhaut
    auge_z = (al[2] + ar[2]) / 2; mitte_y = (al[1] + ar[1]) / 2
    lippen = gewichte(b, 'lips') > 0.3; mund = co[lippen].mean(0)
    nase_k = kopf & (np.abs(co[:, 0]) < 0.012) & (co[:, 2] < auge_z - 0.01) & (co[:, 2] > mund[2] + 0.01)
    nase = co[nase_k][np.argmax(co[nase_k, 1])]
    nase_unten = co[nase_k & (co[:, 1] > nase[1] - 0.012)][:, 2].min()
    kinn_k = kopf & (np.abs(co[:, 0]) < 0.012) & (co[:, 2] < mund[2]) & (co[:, 1] > mund[1] - 0.03)
    kinn = co[kinn_k][np.argmax(co[kinn_k, 1] - 0.5 * (co[kinn_k, 2] - mund[2]))]
    gauss = lambda p, s: np.exp(-np.sum((co - p) ** 2, 1) / (2 * s * s))
    wange_l = np.array([al[0] - 0.012, al[1] - 0.005, auge_z - 0.035]); wange_r = np.array([ar[0] + 0.012, ar[1] - 0.005, auge_z - 0.035])
    vorn = lambda p: co[kopf][np.argmin(np.sum((co[kopf] - p - np.array([0, 0.05, 0])) ** 2, 1))]
    roet = 0.75 * (gauss(vorn(wange_l), 0.02) + gauss(vorn(wange_r), 0.02)) + 1.0 * gauss(nase, 0.014) + 0.45 * gauss(kinn, 0.018)
    ohren = gewichte(b, 'ears') > 0.3
    roet += 0.6 * ohren
    roet = np.clip(roet, 0, 1) * kopf
    lid = np.clip(gauss(al, 0.013) + gauss(ar, 0.013), 0, 1) * kopf
    # Lidrand (nass, glatt): ganz nah an der Augenöffnung
    lidrand = np.clip(gauss(al, auge_r * 0.75) + gauss(ar, auge_r * 0.75), 0, 1) * kopf
    # T-Zone: Stirnmitte und Nasenrücken (talgreicher, glänzt); Wangen rauer
    stirn_mitte = np.array([0.0, mitte_y + 0.01, auge_z + 0.045]); stirn_mitte = vorn(stirn_mitte)
    tzone = np.clip(gauss(stirn_mitte, 0.025) + gauss(nase, 0.016) + 0.6 * gauss((nase + stirn_mitte) / 2, 0.012), 0, 1) * kopf
    wangen = np.clip(gauss(vorn(wange_l), 0.022) + gauss(vorn(wange_r), 0.022), 0, 1) * kopf
    lippe = (gewichte(b, 'lips') > 0.3).astype(float)
    # Schläfen (Äderchen)
    schlaefe = np.clip(gauss(vorn(np.array([al[0] - 0.035, al[1] - 0.03, auge_z + 0.02])), 0.015) +
                       gauss(vorn(np.array([ar[0] + 0.035, ar[1] - 0.03, auge_z + 0.02])), 0.015), 0, 1) * kopf
    # Kopfhaar: MakeHuman-Kopfhaut minus Geheimratsecken und hohe Stirn
    H = F['haar']; scheitel = co[kopf, 2].max()
    ohr_oben = co[ohren, 2].max(); ohr_y = co[ohren, 1].mean(); ohr_unten = co[ohren, 2].min()
    vorne = co[:, 1] > mitte_y - 0.035
    front = np.clip((co[:, 1] - (ohr_y - 0.01)) / 0.07, 0, 1)
    ansatz = auge_z + 0.035 + H['stirn'] * 0.06 + H['ecken'] * 0.032 * np.exp(-((np.abs(co[:, 0]) - 0.045) / 0.02) ** 2)
    schnitt = (1 - front) * (G['Head'][2] + 0.005) + front * ansatz
    seite = (np.abs(co[:, 0]) > 0.055) & (co[:, 1] > ohr_y - 0.035)
    schnitt = np.where(seite, np.maximum(schnitt, ohr_oben + 0.004 - np.clip(ohr_y - co[:, 1], 0, 0.05) * 0.4), schnitt)
    haar = kopf & (co[:, 2] > schnitt) & ~ohren
    # Bart: vor den Ohren, unter der Wangenlinie (Mundwinkel → Koteletten), ohne Lippen und Nasenlöcher
    linie = np.minimum(mund[2] + 0.014 + np.maximum(0, np.abs(co[:, 0]) - 0.026) * 1.25, auge_z - 0.025)
    linie = np.where(np.abs(co[:, 0]) < 0.02, np.minimum(linie, nase_unten - 0.004), linie)
    linie = np.where(np.abs(co[:, 0]) < 0.026, np.maximum(linie, nase_unten - 0.003), linie)
    bartzone = kopf & (co[:, 1] > ohr_y + 0.006) & (co[:, 2] < linie) & (co[:, 2] > kinn[2] - 0.032)
    bartzone &= ~(lippen & (co[:, 2] < mund[2] + 0.002))
    bart = bartzone if F.get('bart') else np.zeros(n, bool)
    # Kopftuch: Kopfhaut, Ohren zur Hälfte, Nacken bis unter die Ohren (im Nacken gebunden)
    tuch = np.zeros(n, bool)
    if K.get('tuch'):
        tuch = kopf & ((haar | ((co[:, 2] > ohr_unten + 0.012) & (co[:, 1] < ohr_y + 0.012))) & (co[:, 2] > schnitt - 0.01))
        tuch |= kopf & (co[:, 1] < ohr_y - 0.02) & (co[:, 2] > ohr_unten - 0.01)
    knie = np.clip(gauss(G['calf_l'], 0.05) + gauss(G['calf_r'], 0.05), 0, 1)
    ell = np.clip(gauss(G['lowerarm_l'], 0.04) + gauss(G['lowerarm_r'], 0.04), 0, 1)
    stirn = kopf & (co[:, 2] > auge_z + 0.02) & ~haar & vorne
    # Sonne und Wind: Stirn, Nase, Wangenknochen, Ohrränder, Nacken, Handrücken, Unterarme (wo die Ärmel enden)
    sonne = np.clip(0.8 * tzone + 0.7 * wangen + 0.5 * ohren + 0.4 * (kopf & (co[:, 1] < ohr_y - 0.02) & (co[:, 2] < ohr_unten)), 0, 1) * kopf
    sonne = np.maximum(sonne, (armv & haut).astype(float) * 0.8)
    z = dict(haut=haut, hemd=hemd, hose=hose, schuh=schuh, haar=haar, bart=bart, kopf=kopf, nur_kopf=nur_kopf, armv=armv, hand=handv, tuch=tuch)
    for k, v in (('m_hemd', hemd), ('m_hose', hose), ('m_schuh', schuh), ('roetung', roet), ('lid', lid), ('haarboden', haar), ('bartboden', bart),
                 ('knie', knie), ('ellbogen', ell), ('stirn', stirn), ('m_kopf', kopf), ('tzone', tzone), ('wangen', wangen), ('lippe', lippe),
                 ('lidrand', lidrand), ('schlaefe', schlaefe), ('sonne', sonne), ('hand', handv), ('bartzone', bartzone)):
        attribut(b, k, np.asarray(v, np.float32))
    log('Zonen: Haut %d, Hemd %d, Hose %d, Schuh %d, Haar %d, Bart %d, Tuch %d Vertices' % tuple(int(x.sum()) for x in (haut, hemd, hose, schuh, haar, bart, tuch)))
    log('Gesicht: Kopfgelenk %.3f, Kinn %.3f, Mund %.3f, Nase unten %.3f, Augen %.3f (r %.4f), Scheitel %.3f' % (
        G['Head'][2], kinn[2], mund[2], nase_unten, auge_z, auge_r, scheitel))
    return z, dict(auge_z=auge_z, auge_l=al, auge_r=ar, auge_radius=auge_r, mund=mund, nase=nase, kinn=kinn, taille=taille, knoechel=knoechel,
                   aermel_ende=aermel_ende, hals=hals, ohr_y=ohr_y, ohr_unten=ohr_unten, scheitel=scheitel)


def kleiden(F, b, z, G):
    """Am Körper bleibt nur, was eng anliegt (D594): Schuhe (Leder um den Fuss) und unter dem Rock Wollstrümpfe (2 mm).
    Hemd, Hose, Jacke, Rock, Schurz, Weste und Kopftuch sind eigene, simulierte Schnittteile (`bewohnerstoff.py`); die
    Körperflächen unter geschlossenen Teilen fallen nach dem Drapieren weg (`verdeckt_loeschen`)."""
    nb = nachbarn(b); co = koord(b); nor = normalen(b); K = F['kleid']
    ab = np.where(z['hose'], 0.002 if K['unten'] == 'rock' else 0.0, 0.0) + np.where(z['schuh'], 0.006, 0.0)
    ab = glaette_feld(ab, nb, 4)
    co = co + nor * ab[:, None]
    co = glaette_ort(co, nb, 10, 0.5, (ab > 0.0015) & ~z['schuh'])
    co = schuhe(co, nb, z['schuh'], G)
    setze_koord(b, co)
    for k in ('m_hemd', 'm_hose', 'm_schuh'):
        attribut(b, k, glaette_feld(lies_attribut(b, k), nb, 1))
    return nb


def schuhe(co, nb, schuh, G):
    """Schuh: jeder Fuss radial auf seine konvexe Hülle gezogen — Zehen verschmelzen zur Kappe, die Sohle wird flach."""
    from mathutils.bvhtree import BVHTree
    co = co.copy()
    for seite, sx in (('l', -1), ('r', 1)):
        m = schuh & (np.sign(co[:, 0]) == sx)
        if m.sum() < 10: continue
        bm = bmesh.new()
        for p in co[m]: bm.verts.new(Vector(p))
        erg = bmesh.ops.convex_hull(bm, input=bm.verts)
        weg = {g for g in erg['geom_interior'] + erg['geom_unused'] if isinstance(g, bmesh.types.BMVert)}
        bmesh.ops.delete(bm, geom=list(weg), context='VERTS')
        bm.normal_update()
        for v in bm.verts: v.co += v.normal * 0.003
        bvh = BVHTree.FromBMesh(bm)
        idx = np.where(m)[0]; ztop = co[idx, 2].max()
        A = np.array(G['foot_' + seite]); A[2] = 0.045; A[1] -= 0.045
        B = np.array(G['ball_' + seite]); B[2] = 0.03
        AB = B - A
        for i in idx:
            t = np.clip((co[i] - A) @ AB / (AB @ AB), 0, 1); c = A + AB * t; d = co[i] - c
            if np.linalg.norm(d) < 1e-6: continue
            q, _, _, _ = bvh.ray_cast(Vector(c), Vector(d / np.linalg.norm(d)))
            if q is None: continue
            w = np.clip((ztop - co[i, 2]) / 0.035, 0, 1)
            co[i] = co[i] * (1 - w) + np.array(q) * w
        bm.free()
    co = glaette_ort(co, nb, 3, 0.5, schuh)
    co[schuh, 2] = np.maximum(co[schuh, 2], 0.0)
    return co


def ring(name, b, maske, mitte, achse, t0, breite, dicke, n=28):
    """Wulst um den Körper (Hosenbund, aufgekrempelter Ärmel); Gewichte vom Körper."""
    co = koord(b); a = np.array(achse, float); a /= np.linalg.norm(a)
    u = np.cross(a, [0, 0, 1.0] if abs(a[2]) < 0.9 else [1.0, 0, 0]); u /= np.linalg.norm(u); w = np.cross(a, u)
    d = co - mitte; t = d @ a
    sel = maske & (np.abs(t - t0) < breite * 0.6)
    ph = np.arctan2(d[sel] @ w, d[sel] @ u); r = np.sqrt((d[sel] @ u) ** 2 + (d[sel] @ w) ** 2)
    rad = np.zeros(n)
    for i in range(n):
        wi = 2 * math.pi * i / n; dw = np.abs((ph - wi + math.pi) % (2 * math.pi) - math.pi)
        rad[i] = r[dw < 2 * math.pi / n].max() if (dw < 2 * math.pi / n).any() else np.nan
    gut = ~np.isnan(rad); rad = np.interp(np.arange(n), np.arange(n)[gut], rad[gut], period=n)
    vs = []
    for i in range(n):
        wi = 2 * math.pi * i / n; e = u * math.cos(wi) + w * math.sin(wi)
        for dt, dr in ((-breite / 2, 0.001), (breite / 2, 0.001), (breite / 2 * 0.8, dicke), (-breite / 2 * 0.8, dicke)):
            vs.append(mitte + a * (t0 + dt) + e * (rad[i] + dr))
    fs = []
    for i in range(n):
        j = (i + 1) % n
        for k in range(4):
            fs.append((i * 4 + k, j * 4 + k, j * 4 + (k + 1) % 4, i * 4 + (k + 1) % 4))
    o = netz(name, vs, fs)
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    gewichte_uebertragen(o, b, maske)
    return o


def saum_hoehe(bis, G):
    """Saumhöhe aus einem Wort: `knie` knapp unters Knie, `wade` Mitte Wade, sonst Zahl in m."""
    if bis == 'knie': return float(G['calf_l'][2]) - 0.03
    if bis == 'wade': return float(G['calf_l'][2] * 0.55 + G['foot_l'][2] * 0.45)
    return float(bis)


def schurz(F, b, z, M, G, fein=False):
    """Schurz (D590 neu): eine Bahn vor dem Körper vom Bund (oder mit Latz von der Brust) bis knapp unters Knie.

    Was ihn bis D577 zum Rock machte (gemessen am Wirt): 47 cm breit, also über beide Beine bis an die Seiten, unten 8 %
    ausgestellt und 85 % an den Oberschenkeln gehängt — er spreizte sich mit den Beinen. Jetzt wie ein Wirtsschurz: Breite
    aus dem Inhalt (36–40 cm, die Beine schauen seitlich vor), unten gerade, dicht vor dem Körper (8 mm Luft; er fällt
    nur dort senkrecht, wo der Bauch vorsteht — Physik), Seiten an die Hüfte gebogen, leichte Längsfalten aus dem Gewicht
    des Tuchs. Gewichte: Mitte am Becken (die Bahn hängt), die Ränder je zur Hälfte am eigenen Oberschenkel."""
    S = F['kleid']['schurz']; co = koord(b)
    z0 = M['taille'] + 0.01; z1 = saum_hoehe(S['bis'], G)
    if S.get('latz'): z0 = float(G['spine_03'][2]) + 0.04
    nu, nv = (25, max(16, int((z0 - z1) / 0.014))) if fein else (13, 16); halb = S['breite'] / 2
    xs = np.linspace(-halb, halb, nu); zs = np.linspace(z0, z1, nv)
    rumpf = ~z['armv'] & (co[:, 2] < z0 + 0.03) & (co[:, 2] > z1 - 0.05)
    vs = []; lauf = np.full(nu, -1.0)
    for j, zz in enumerate(zs):
        for i, xx in enumerate(xs):
            s = rumpf & (np.abs(co[:, 0] - xx) < 0.03) & (np.abs(co[:, 2] - zz) < 0.025)
            y = co[s, 1].max() if s.any() else np.nan
            if np.isnan(y):
                s2 = rumpf & (np.abs(co[:, 2] - zz) < 0.025)
                y = co[s2, 1].max() - (abs(xx) - 0.1) * 0.5 if s2.any() else lauf[i]
            lauf[i] = max(lauf[i], y + 0.008) if j else y + 0.008
            t = j / (nv - 1)
            falte = 0.004 * t * math.sin((xx + halb) / (2 * halb) * 5 * math.pi)
            vs.append((xx, lauf[i] + falte, zz))
    vs = np.array(vs)
    for j in range(nv):
        for i in range(nu):
            vs[j * nu + i, 1] -= (xs[i] / halb) ** 2 * 0.045
    fs = [(j * nu + i, j * nu + i + 1, (j + 1) * nu + i + 1, (j + 1) * nu + i) for j in range(nv - 1) for i in range(nu - 1)]
    o = netz('Schurz', vs, fs)
    gruppen = ('pelvis', 'thigh_l', 'thigh_r', 'spine_01', 'spine_02', 'spine_03')
    for g in gruppen: o.vertex_groups.new(name=g)
    zb = M['taille'] + 0.01
    for v in o.data.vertices:
        x, zz = v.co.x, v.co.z
        if zz > zb:      # Latz: hängt an der Brust
            t = np.clip((zz - zb) / max(z0 - zb, 0.01), 0, 1)
            o.vertex_groups['spine_03'].add([v.index], t, 'REPLACE'); o.vertex_groups['spine_01'].add([v.index], 1 - t, 'REPLACE'); continue
        t = np.clip((zb - zz) / (zb - z1), 0, 1)
        rand = np.clip(abs(x) / halb, 0, 1)
        bein = (0.25 + 0.3 * rand) * t ** 1.2
        sl = np.clip(0.5 - x / 0.06, 0, 1); sr = 1 - sl
        o.vertex_groups['pelvis'].add([v.index], 1 - bein, 'REPLACE')
        if bein * sl > 0.001: o.vertex_groups['thigh_l'].add([v.index], bein * sl, 'REPLACE')
        if bein * sr > 0.001: o.vertex_groups['thigh_r'].add([v.index], bein * sr, 'REPLACE')
    log('Schurz: %.2f m breit, %.2f … %.2f m hoch' % (S['breite'], z1, z0))
    return o


# ───────────────────────────── Haar und Bart als Karten (D590) ─────────────────────────────
# Echtzeit-Haar wie in heutigen Spielfiguren: eine Kappe mit Strähnentextur verdeckt die Kopfhaut, darauf liegen in
# Schichten einzelne Strähnenkarten (schmale Bänder mit Alpha), die der Kopfform folgen und am Ende abheben. Der Atlas hat
# vier Spalten: 0 Kappe Haar, 1 Karte Haar, 2 Kappe Bart (dichte kurze Haare), 3 Karte Bart (kurz, gewellt).


def haaratlas(pfad, F, W=1024, H=512):
    """Strähnenatlas (RGBA). Zeile 0 des Felds = Wurzel (V = 0 in der Karte). Strähnen 1 px (~0,06 mm auf einer 1,6 cm
    breiten Karte, echtes Haar 0,05–0,1 mm), in Büscheln, die zur Spitze zusammenlaufen; an der Wurzel dunkler (Eigenschatten
    im Haarvolumen), zur Spitze heller und durchscheinend. Kappen kacheln in V, Karten nicht."""
    rs = np.random.RandomState(590); img = np.zeros((H, W, 4), np.float32)
    HA = F['haar']; BA = F.get('bart') or dict(farbe=HA['farbe'], grau=HA['grau'])
    breite = W // 4
    GRAU = np.array((0.55, 0.53, 0.50))
    def farbe_von(A, kappe=False):
        # Kappe: Mischfarbe mit wenig Streuung — sie ist die Haarmasse unter den Karten; einzelne graue Haare dort
        # werden auf ~1 mm Texel zu Flecken (Tarnmuster). Karten: Salz-und-Pfeffer je Strähne wie echtes Ergrauen.
        if kappe: return (GRAU * A['grau'] + np.array(A['farbe']) * (1 - A['grau'])) * (0.9 + 0.2 * rs.rand())
        grau = rs.rand() < A['grau']
        return np.array(GRAU if grau else A['farbe']) * (0.85 + 0.3 * rs.rand())
    def straehne(x0, pfad_u, v0, L, c, a0, kachel=False, schatten=0.55):
        L = L if kachel else min(L, H - 1 - v0)                     # Karten: die Spitze liegt im Feld, kein harter Schnitt
        for k in range(int(L)):
            t = k / max(L, 1); v = v0 + k
            if kachel: v %= H
            uu = pfad_u(t); xi = int(uu); fr = uu - xi
            # zur Spitze früher dünner (sonst enden Büschel als Block); Karten an der Wurzel eingeblendet (keine Kammkante)
            a = a0 * (1 - t ** 1.6) * (1.0 if kachel else min(1.0, t / 0.06 + 0.15))
            for xx, g in ((xi, 1.0), (xi + 1, fr)):           # ~1,5 px breit, Kante weich
                ag = a * g
                if x0 <= xx < x0 + breite and ag > img[v, xx, 3]:
                    img[v, xx, :3] = c * (schatten + (1 - schatten) * t); img[v, xx, 3] = ag
    def kappe_feld(x0, A, anzahl, laenge, wellig):
        for _ in range(anzahl):
            u = x0 + 2 + rs.rand() * (breite - 4); sw = (rs.rand() - 0.5) * 6; ph = rs.rand() * 6
            straehne(x0, lambda t, u=u, sw=sw, ph=ph: u + sw * t * t + wellig * math.sin(t * 8 + ph), rs.randint(H),
                     (0.3 + 0.7 * rs.rand()) * laenge, farbe_von(A, True), 0.8 + 0.2 * rs.rand(), kachel=True, schatten=0.8)
    def karte_feld(x0, A, buesche, je, wellig, wirr):
        for _ in range(buesche):
            mitte = x0 + breite * (0.12 + 0.76 * rs.rand()); ziel = mitte + (rs.rand() - 0.5) * breite * 0.25 * (1 + wirr)
            spreiz = breite * (0.06 + 0.08 * rs.rand()); Lb = (0.55 + 0.45 * rs.rand()) * H
            for _ in range(je):
                u0 = mitte + rs.randn() * spreiz; ph = rs.rand() * 6; zus = 0.55 + 0.4 * rs.rand()
                straehne(x0, lambda t, u0=u0, ph=ph, zus=zus: u0 + (ziel - u0) * zus * t + wellig * math.sin(t * 7 + ph),
                         int(rs.rand() * 0.12 * H), Lb * (0.7 + 0.3 * rs.rand()), farbe_von(A), 0.75 + 0.25 * rs.rand())
    kappe_feld(0, HA, int(9000 * HA.get('dichte', 1.0)), H * 0.35, 0.6)
    karte_feld(breite, HA, 11, 32, 1.0 + 4 * HA.get('wirr', 0), HA.get('wirr', 0))      # ~45 % Deckung an der Wurzel: Ränder fransen
    kappe_feld(2 * breite, BA, 6000, H * 0.18, 0.8)
    karte_feld(3 * breite, BA, 14, 32, 2.0, 0.4)
    mittel = img[img[:, :, 3] > 0.3, :3].mean(0); leer = img[:, :, 3] < 0.05; img[leer, :3] = mittel
    bi = bpy.data.images.new('haaratlas', W, H, alpha=True); bi.pixels.foreach_set(img.ravel()); bi.filepath_raw = pfad; bi.file_format = 'PNG'; bi.save()
    return pfad


def kappe(name, b, maske, abstand, uv_fn, spalte, glatt=2):
    """Haarkappe: Fläche über `maske` im Abstand `abstand`, UV in Spalte `spalte` des Atlas (V kachelt). Nach dem Glätten
    wird jeder Punkt auf die Körperfläche zurückgelegt (Glätten schrumpft die Kappe sonst unter die Kopfhaut)."""
    bm0 = bmesh.new(); bm0.from_mesh(b.data); bm0.verts.ensure_lookup_table()
    bmesh.ops.delete(bm0, geom=[v for v in bm0.verts if not maske[v.index]], context='VERTS')
    bmesh.ops.delete(bm0, geom=[v for v in bm0.verts if not v.link_faces], context='VERTS')
    for _ in range(glatt): bmesh.ops.smooth_vert(bm0, verts=bm0.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bvh = bvh_aus(b)
    p = []
    for v in bm0.verts:
        q, n, _, _ = bvh.find_nearest(v.co)
        p.append(np.array(q) + np.array(n) * abstand)
    p = np.array(p)
    vi = {v: i for i, v in enumerate(bm0.verts)}; fs = [[vi[v] for v in f.verts] for f in bm0.faces]
    bm0.free()
    u, v = uv_fn(p); u = (np.clip(u, 0.02, 0.98) + spalte) / 4.0
    o = netz(name, p, fs, uv=np.stack([u, v], 1))
    gewichte_uebertragen(o, b, maske)
    return o


def karten(name, b, maske, fluss, n_karten, laenge, breite, spalte, saat, heben=(0.002, 0.012), segmente=3, ausschluss=None):
    """Strähnenkarten: Wurzeln flächengewichtet auf `maske` gesät; jede Karte läuft in `segmente` Stücken entlang `fluss`
    (Richtung je Punkt und Normale) über die Fläche, hebt zur Spitze von `heben[0]` auf `heben[1]` ab und wird schmaler.
    UV: U quer in Spalte `spalte`, V von der Wurzel (0) zur Spitze (1)."""
    rs = np.random.RandomState(saat)
    bvh = bvh_aus(b, maske | np.zeros(len(b.data.vertices), bool))
    bvh_alles = bvh_aus(b)
    me = b.data; co = koord(b)
    tri = [p for p in me.polygons if all(maske[i] for i in p.vertices)]
    if not tri: return None
    fl = np.array([p.area for p in tri]); fl /= fl.sum()
    vs, fs, uvs = [], [], []
    for k in range(n_karten):
        p = tri[rs.choice(len(tri), p=fl)]
        ecken = co[list(p.vertices)]; g = rs.dirichlet(np.ones(len(ecken)))
        punkt = g @ ecken
        if ausschluss is not None and ausschluss(punkt): continue
        L = laenge * (0.7 + 0.6 * rs.rand()); Bk = breite * (0.75 + 0.5 * rs.rand())
        q, nrm, _, _ = bvh_alles.find_nearest(Vector(punkt))
        pk = np.array(q); nk = np.array(nrm)
        dreh = (rs.rand() - 0.5) * 0.5
        reihe = []
        for s in range(segmente + 1):
            t = s / segmente
            d = fluss(pk, nk); d = d - nk * (d @ nk); dn = np.linalg.norm(d)
            d = d / dn if dn > 1e-6 else np.cross(nk, [1, 0, 0])
            # leicht gedreht (Strähnen kreuzen sich), quer zur Fläche
            q_ = np.cross(nk, d); d = d * math.cos(dreh) + q_ * math.sin(dreh); q_ = np.cross(nk, d)
            hoch = heben[0] + (heben[1] - heben[0]) * t ** 1.5
            reihe.append((pk + nk * hoch, q_ * Bk * 0.5 * (1 - 0.55 * t), t))
            if s < segmente:
                ziel = pk + d * (L / segmente)
                q2, n2, _, _ = bvh_alles.find_nearest(Vector(ziel))
                if q2 is None: break
                pk, nk = np.array(q2), np.array(n2)
        off = len(vs)
        u0, u1 = spalte / 4 + 0.01, (spalte + 1) / 4 - 0.01
        for mitte, quer, t in reihe:
            vs += [mitte - quer, mitte + quer]; uvs += [(u0, t), (u1, t)]
        for s in range(len(reihe) - 1):
            a = off + 2 * s; fs.append((a, a + 1, a + 3, a + 2))
    if not fs: return None
    o = netz(name, vs, fs, uv=np.array(uvs))
    gewichte_uebertragen(o, b, maske)
    return o


def haar_und_bart(F, b, G, M):
    """Haarkappe + Strähnenkarten (Kopf), Bartkappe + Bartkarten; Knoten oder Kopftuch je `haar.art`."""
    co = koord(b); kopfv = lies_attribut(b, 'm_kopf') > 0.5
    mitte = np.array([G['Head'][0], co[kopfv, 1].mean(), G['Head'][2] + 0.075])
    H, B = F['haar'], F.get('bart')
    nb = nachbarn(b)
    def weiter(m):
        return m | np.array([m[x].any() if len(x) else False for x in nb])
    def uv_kopf(p):
        d = p - mitte; phi = np.arctan2(d[:, 1], d[:, 2])
        return (d[:, 0] + 0.085) / 0.17, phi * 0.30 / 0.30          # V kachelt ~3× je Kopfbogen: feinere Strähnen
    def uv_bart(p):
        d = p - mitte; az = np.arctan2(d[:, 0], d[:, 1])
        return (az + 1.6) / 3.2, -p[:, 2] / 0.30
    teile = []
    haarboden = lies_attribut(b, 'haarboden') > 0.5
    knoten_ort = np.array([0.0, M['ohr_y'] - 0.085, M['auge_z'] + 0.02])
    def fluss_kopf(p, n):
        if H['art'] == 'knoten': return knoten_ort - p
        w = np.clip(n[2] + max(n[1], 0), 0, 1)
        return w * np.array([0, -1.0, 0]) + (1 - w) * np.array([0, -0.15, -1.0])
    if H['art'] == 'tuch':
        # unter dem Tuch: nur die Kappe am Stirnrand sichtbar (Haaransatz), keine Karten
        innen = haarboden & ~np.array([(~haarboden[x]).any() if len(x) else False for x in nb])
        teile.append(kappe('Haar_Kopf', b, innen, 0.003, uv_kopf, 0))
    else:
        # Kappe genau auf der Haarzone (nicht darüber hinaus): den Rand weichen die Ansatzkarten auf
        loch = ~haarboden & np.array([haarboden[x].all() if len(x) else False for x in nb])   # Einzellöcher der Zone füllen
        teile.append(kappe('Haar_Kopf', b, haarboden | loch, 0.0025, uv_kopf, 0))
        flaeche = sum(p.area for p in b.data.polygons if all(haarboden[i] for i in p.vertices))
        n = int(flaeche * 1e4 / (H['laenge'] * 100 * 1.2) * 3.0 * H.get('dichte', 1.0))   # ~3-fache Deckung
        n = min(n, 420)
        kk = karten('Haar_Karten', b, haarboden, fluss_kopf, n, H['laenge'], 0.012, 1, 5900,
                    heben=(0.002, 0.0035 + 0.002 * H['laenge'] / 0.04 + 0.005 * H.get('wirr', 0)))
        if kk: teile.append(kk)
        # Haaransatz: kurze Karten auf dem Rand der Haarzone, flach nach hinten — kein harter Kappenrand
        rand = haarboden & np.array([(~haarboden[x]).any() if len(x) else False for x in nb])
        rand_zone = weiter(rand) & haarboden
        ka = karten('Haar_Ansatz', b, rand_zone, fluss_kopf, min(int(rand.sum() * 1.2), 120), H['laenge'] * 0.6, 0.009, 1, 5902,
                    heben=(0.0015, 0.003), segmente=2)
        if ka: teile.append(ka)
        log('Haarkarten: %d auf %.0f cm², Ansatz %d Randpunkte' % (n, flaeche * 1e4, rand.sum()))
        if H['art'] == 'knoten':
            bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=7, radius=0.038, location=tuple(knoten_ort + np.array([0, -0.02, 0])))
            kn = bpy.context.active_object; kn.name = 'Haar_Knoten'; kn.scale = (1.0, 0.75, 0.8)
            bpy.ops.object.transform_apply(scale=True)
            me = kn.data; l = me.uv_layers[0]
            for lp in me.loops:
                c = me.vertices[lp.vertex_index].co - Vector(knoten_ort)
                l.data[lp.index].uv = ((math.atan2(c.x, c.z) / math.pi * 0.5 + 0.5) * 0.24 + 0.005, c.y * 4)
            gewichte_uebertragen(kn, b, kopfv)
            teile.append(kn)
    if B:
        bart = lies_attribut(b, 'bartboden') > 0.5
        teile.append(kappe('Haar_Bart', b, bart, 0.0015, uv_bart, 2, glatt=1))
        def fluss_bart(p, n): return np.array([0, 0.25, -1.0])
        mund = M['mund']
        # Mund frei: keine Kartenwurzel auf den Lippen und keine über der Oberlippe, deren Karte über den Mund hängt
        # (den Schnurrbart trägt die Kappe)
        def am_mund(p): return abs(p[0] - mund[0]) < 0.028 and -0.008 < p[2] - mund[2] < 0.022
        flaeche = sum(p.area for p in b.data.polygons if all(bart[i] for i in p.vertices))
        n = min(int(flaeche * 1e4 / (B['laenge'] * 100 * 1.0) * 2.0 * B.get('dichte', 1.0)), 280)
        bk = karten('Bart_Karten', b, bart, fluss_bart, n, B['laenge'], 0.008, 3, 5901, heben=(0.001, 0.002 + 0.12 * B['laenge']), segmente=2, ausschluss=am_mund)
        if bk: teile.append(bk)
        log('Bartkarten: %d auf %.0f cm²' % (n, flaeche * 1e4))
    return teile


# ───────────────────────────── Augen: Hornhaut und Tränenrand (D590) ─────────────────────────────


def augen_nass(b, teile, M):
    """Je Auge eine Hornhaut (Kappe vor der Iris, wölbt sich um ~6 % des Augenradius vor — die Hornhaut sitzt real 2–3 mm
    vor dem Augapfel) und ein Tränenrand: ein schmales Band zwischen Lidkante (offene Ränder des Körpernetzes am Auge)
    und Augapfel — der feuchte Meniskus, der die dunkle Fuge zwischen Lid und Auge schliesst."""
    eo = teile['eyes']; ec = koord(eo)
    erg = []
    for name, c in (('l', M['auge_l']), ('r', M['auge_r'])):
        seite = (ec[:, 0] < 0) if name == 'l' else (ec[:, 0] >= 0)
        R = M['auge_radius']
        vorn = np.array([0.0, 1.0, 0.0])
        u = np.cross(vorn, [0, 0, 1.0]); u /= np.linalg.norm(u); w = np.cross(vorn, u)
        vs, fs = [], []
        ringe, seg, th_max = 5, 16, math.radians(52)
        vs.append(c + vorn * R * 1.065)
        for i in range(1, ringe + 1):
            th = th_max * i / ringe
            r_ = R * (1.012 + 0.053 * math.cos(th / th_max * math.pi / 2) ** 2)
            for j in range(seg):
                ph = 2 * math.pi * j / seg
                vs.append(c + r_ * (vorn * math.cos(th) + math.sin(th) * (u * math.cos(ph) + w * math.sin(ph))))
        for j in range(seg): fs.append((0, 1 + j, 1 + (j + 1) % seg))
        for i in range(ringe - 1):
            for j in range(seg):
                a = 1 + i * seg; fs.append((a + j, a + (j + 1) % seg, a + seg + (j + 1) % seg, a + seg + j))
        o = netz('Hornhaut_' + name, vs, fs); gewichte_uebertragen(o, eo); erg.append(o)
    # Tränenrand: das Körpernetz ist am Auge geschlossen (MakeHuman führt das Lid nach innen). Je Richtung um die Blickachse
    # liegt die Lidkante dort, wo die Haut dem Augapfel am nächsten an die Blickachse kommt; ein schmales Band auf dem
    # Augapfel entlang dieser Kante ist der Meniskus aus Tränenflüssigkeit.
    co = koord(b); vs, fs = [], []
    for c in (M['auge_l'], M['auge_r']):
        R = M['auge_radius']; d = co - c; r = np.linalg.norm(d, axis=1)
        nah = (r < R * 1.5) & (r > R * 0.9) & (d[:, 1] > 0)
        dn = d[nah] / r[nah, None]; th = np.arccos(np.clip(dn[:, 1], -1, 1)); ph = np.arctan2(dn[:, 2], dn[:, 0])
        n_ph = 24; kante = np.full(n_ph, np.nan)
        for i in range(n_ph):
            wi = -math.pi + 2 * math.pi * (i + 0.5) / n_ph; sel = np.abs((ph - wi + math.pi) % (2 * math.pi) - math.pi) < math.pi / n_ph
            if sel.any(): kante[i] = th[sel].min()
        gut = ~np.isnan(kante)
        if gut.sum() < 6: continue
        kante = np.interp(np.arange(n_ph), np.arange(n_ph)[gut], kante[gut], period=n_ph)
        kante = np.convolve(np.r_[kante[-1:], kante, kante[:1]], [0.25, 0.5, 0.25], 'valid')
        off = len(vs)
        for i in range(n_ph):
            wi = -math.pi + 2 * math.pi * (i + 0.5) / n_ph
            for dth, rr in ((-0.05, 1.012), (0.06, 1.004)):
                t_ = kante[i] + dth
                e_ = np.array([math.sin(t_) * math.cos(wi), math.cos(t_), math.sin(t_) * math.sin(wi)])
                vs.append(c + e_ * R * rr)
        for i in range(n_ph):
            j = (i + 1) % n_ph; fs.append((off + 2 * i, off + 2 * j, off + 2 * j + 1, off + 2 * i + 1))
    if fs:
        t = netz('Traenenrand', vs, fs); gewichte_uebertragen(t, eo); erg.append(t)
    log('Augen: Hornhaut %d Dreiecke, Tränenrand %d Kanten' % (sum(dreiecke(o) for o in erg[:2]), len(fs)))
    return erg


# ───────────────────────────── Kopf mit eigener Karte (D590) ─────────────────────────────


def kopf_uv(b):
    """Kopfflächen (alle Vertices am Kopfknochen) bekommen eigene UV-Inseln, neu gepackt auf 0…1 — sie werden in eine eigene
    Karte gebacken (`Haut_Kopf`). Die ursprüngliche MakeHuman-UV bleibt als `UV_MH` (die Häute werden damit gelesen)."""
    me = b.data
    me.uv_layers.active = me.uv_layers[0]
    alt = me.uv_layers.new(name='UV_MH', do_init=True)
    me.uv_layers.active = me.uv_layers[0]
    kopf = lies_attribut(b, 'm_kopf') > 0.5
    dom = dominanz(b); nur = np.isin(dom, ['Head', 'head'])
    mi = np.array([1 if all(nur[i] for i in p.vertices) else 0 for p in me.polygons], np.int32)
    aktiv(b); bpy.ops.object.mode_set(mode='EDIT')
    bm = bmesh.from_edit_mesh(me); bm.faces.ensure_lookup_table()
    for f in bm.faces: f.select_set(bool(mi[f.index]))
    bmesh.update_edit_mesh(me)
    ts = bpy.context.scene.tool_settings; ts.use_uv_select_sync = True
    bpy.ops.uv.pack_islands(udim_source='CLOSEST_UDIM', rotate=False, scale=True, margin=0.006)
    bpy.ops.object.mode_set(mode='OBJECT')
    log('Kopf-UV: %d von %d Flächen eigene Karte' % (mi.sum(), len(mi)))
    return mi


def _gauss_fft(a, sigma):
    """Gaussfilter über FFT (periodisch) — nur numpy (Blender hat kein scipy)."""
    h, w = a.shape; fy = np.fft.fftfreq(h)[:, None]; fx = np.fft.rfftfreq(w)[None, :]
    k = np.exp(-2 * (math.pi * sigma) ** 2 * (fx ** 2 + fy ** 2))
    return np.fft.irfft2(np.fft.rfft2(a) * k, s=a.shape)


def uv_maske(me, px):
    """Deckung der UV-Inseln eines Netzes als Bild (Dreiecke gerastert) — wo der Scan Daten hat."""
    me.calc_loop_triangles()
    a = np.zeros(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', a); uv = a.reshape(-1, 2) * px
    m = np.zeros((px, px), bool)
    for t in me.loop_triangles:
        p = uv[list(t.loops)]; x0, y0 = np.floor(p.min(0)).astype(int); x1, y1 = np.ceil(p.max(0)).astype(int)
        x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, px - 1), min(y1, px - 1)
        if x1 < x0 or y1 < y0: continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        (ax, ay), (bx, by), (cx, cy) = p
        d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-9: continue
        l1 = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / d; l2 = ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / d
        innen = (l1 >= -0.01) & (l2 >= -0.01) & (1 - l1 - l2 >= -0.01)
        m[y0:y1 + 1, x0:x1 + 1] |= innen
    return m.astype(np.float64)


def lps_karten(ordner, L):
    """Hochpass des LPS-Scans (4096er Verschiebungskarte → 2048): R = feine Poren, G = Falten (Mittelband), B = Deckung;
    dazu die Farbunruhe des Scans (Hochpass der Farbkarte). Normierte Faltung über die gerasterten UV-Inseln: der Rand der
    Inseln läuft nicht aus."""
    ziel = os.path.join(ordner, 'lps_relief.png'); ziel2 = os.path.join(ordner, 'lps_farbe.png')
    if os.path.exists(ziel) and os.path.exists(ziel2): return ziel, ziel2
    im = bpy.data.images.load(LPS('Infinite-Level_02_Disp_NoSmoothUV-4096.jpg')); w, h = im.size
    a = np.zeros(w * h * 4, np.float32); im.pixels.foreach_get(a); d = a.reshape(h, w, 4)[:, :, 0].astype(np.float64)
    d = d.reshape(h // 2, 2, w // 2, 2).mean((1, 3))       # 2048²
    maske = uv_maske(L.data, d.shape[0])
    maske = (_gauss_fft(maske, 4) > 0.97).astype(np.float64)        # Rand der Inseln weg
    def tief(x, s, mk):
        return _gauss_fft(x * mk, s) / np.maximum(_gauss_fft(mk, s), 1e-4)
    fein = (d - tief(d, 6, maske)) * maske; mitte = (tief(d, 6, maske) - tief(d, 40, maske)) * maske
    sf, sm = fein[maske > 0].std(), mitte[maske > 0].std()
    rgb = np.stack([0.5 + np.clip(fein / sf * 0.12, -0.5, 0.5), 0.5 + np.clip(mitte / sm * 0.12, -0.5, 0.5), _gauss_fft(maske, 3)], -1)
    def speichern(pfad, rgb_, name):
        hh, ww = rgb_.shape[:2]
        bi = bpy.data.images.new(name, ww, hh, alpha=False); px = np.ones((hh, ww, 4), np.float32); px[:, :, :3] = rgb_
        bi.pixels.foreach_set(px.ravel()); bi.filepath_raw = pfad; bi.file_format = 'PNG'; bi.save()
    speichern(ziel, rgb, 'lps_relief')
    cm = bpy.data.images.load(LPS('Map-COL.jpg')); cw, ch = cm.size
    c = np.zeros(cw * ch * 4, np.float32); cm.pixels.foreach_get(c); c = c.reshape(ch, cw, 4)[:, :, :3].astype(np.float64)
    mk = maske.reshape(ch, maske.shape[0] // ch, cw, maske.shape[1] // cw).mean((1, 3))
    hp = np.stack([c[:, :, i] - tief(c[:, :, i], 10, mk) for i in range(3)], -1) * mk[:, :, None]
    speichern(ziel2, np.clip(0.5 + np.clip(hp, -0.018, 0.018), 0, 1), 'lps_farbe')     # nur Unruhe, keine Brauen/Stoppeln des Scans
    log('LPS-Karten: Poren σ %.4f, Falten σ %.4f, Deckung %.0f %%' % (sf, sm, 100 * maske.mean()))
    return ziel, ziel2


def umeyama(P, Q):
    """Ähnlichkeitsabbildung (Drehung, gleichmässiger Massstab, Verschiebung) P → Q nach Umeyama 1991."""
    mp, mq = P.mean(0), Q.mean(0); Pc, Qc = P - mp, Q - mq
    U, S, Vt = np.linalg.svd(Qc.T @ Pc / len(P))
    D = np.eye(3); D[2, 2] = np.sign(np.linalg.det(U @ Vt))
    R = U @ D @ Vt; s = np.trace(np.diag(S) @ D) / (Pc ** 2).sum(1).mean()
    return R, s, mq - s * R @ mp


LPS_FELD = 0.30       # Kantenlänge (m) des Frontbilds, in das der Scan projiziert wird


def lps_uebertragen(F, b, kopf_mi, M, ordner):
    """LPS-Scan als Frontprojektion auf den Kopf (Projektionsmalerei statt Flächentransfer — die Kopfformen sind zu
    verschieden, ein Backen von Fläche zu Fläche liess Löcher an Nase und Mund):
      1. Merkmale des Scans über seine UV finden (Augen, Nasenspitze, Mund), per Ähnlichkeit auf die Merkmale des
         MakeHuman-Kopfs legen (Umeyama);
      2. Relief (R Poren, G Falten, B Deckung) und Farbunruhe des Scans von vorn orthografisch rendern (`LPS_FELD`);
      3. im Material: Objektkoordinaten (x, z) über eine **exakte** affine Abbildung aus drei Merkmalen (beide Augen, Mund)
         ins Frontbild — die Augen und der Mund des Scans liegen genau auf denen der Figur; an Flanken (Normale quer zur
         Blickrichtung) blendet die Projektion aus.
    Ergebnis: dict(bilder=(relief.exr, farbe.exr), affin=(a, b, c, d, e, f)) mit u = a·x + b·z + c, v = d·x + e·z + f."""
    vor = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=LPS('LeePerrySmith.glb'))
    L = next(o for o in bpy.data.objects if o not in vor and o.type == 'MESH')
    for o in list(bpy.data.objects):
        if o not in vor and o is not L: bpy.data.objects.remove(o, do_unlink=True)
    aktiv(L); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    relief, farbe = lps_karten(os.path.dirname(ordner), L)
    me = L.data; co = koord(L); uv = np.zeros((len(co), 2))
    for l in me.loops: uv[l.vertex_index] = me.uv_layers[0].data[l.index].uv
    bei = lambda u, v: co[np.argmin(((uv - [u, v]) ** 2).sum(1))]
    eL, eR, mund, nase0 = bei(0.452, 0.704), bei(0.546, 0.704), bei(0.5, 0.533), bei(0.5, 0.602)
    nrm = np.cross(eR - eL, mund - (eL + eR) / 2); nrm /= np.linalg.norm(nrm)
    if (nase0 - (eL + eR + mund) / 3) @ nrm < 0: nrm = -nrm
    nah = np.linalg.norm(co - nase0, axis=1) < 0.25 * np.linalg.norm(eR - eL)
    nase = co[nah][np.argmax(co[nah] @ nrm)]
    R_ = M['auge_radius']
    mh = lambda c: c + np.array([0, R_ * 0.9, 0])
    Q = np.array([mh(M['auge_l']), mh(M['auge_r']), M['nase'], M['mund']])
    best = None
    for P in (np.array([eL, eR, nase, mund]), np.array([eR, eL, nase, mund])):
        R, s, t = umeyama(P, Q); rest = np.linalg.norm((s * (R @ P.T)).T + t - Q, axis=1).max()
        if best is None or rest < best[3]: best = (R, s, t, rest, P)
    R, s, t, rest, P = best
    setze_koord(L, (s * (R @ co.T)).T + t)
    Pw = (s * (R @ P.T)).T + t                    # Merkmale des Scans nach dem Auflegen
    log('LPS auf Kopf: Massstab %.4f, grösster Merkmalsrest %.1f mm (vor der affinen Feinlage)' % (s, rest * 1000))
    # Frontbild: Kamera vor dem Gesicht (+Y), schaut nach −Y; Bild-U nach −X (rechts im Bild = links der Figur)
    cx, cz = float((Q[0, 0] + Q[1, 0]) / 2), float(M['auge_z'] - 0.02)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 4
    sc.render.resolution_x = sc.render.resolution_y = BUDGET['kopf_px']; sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '16'
    sc.view_settings.view_transform = 'Standard'
    kd = bpy.data.cameras.new('lpskam'); kd.type = 'ORTHO'; kd.ortho_scale = LPS_FELD; kd.clip_end = 3
    ko = bpy.data.objects.new('lpskam', kd); sc.collection.objects.link(ko); sc.camera = ko
    ko.location = (cx, 1.0, cz); ko.rotation_euler = (math.radians(90), 0, math.radians(180))
    sichtbar = {o: o.hide_render for o in sc.objects}
    for o in sc.objects: o.hide_render = o is not L
    w = bpy.data.worlds.new('lpsw'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 0.0
    erg = []
    for quelle, name in ((relief, 'lps_front_relief'), (farbe, 'lps_front_farbe')):
        mt = bpy.data.materials.new('lps'); mt.use_nodes = True; nt = mt.node_tree; nt.nodes.clear()
        tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(quelle, check_existing=True); tx.image.colorspace_settings.name = 'Non-Color'
        em = nt.nodes.new('ShaderNodeEmission'); out = nt.nodes.new('ShaderNodeOutputMaterial')
        nt.links.new(tx.outputs['Color'], em.inputs['Color']); nt.links.new(em.outputs[0], out.inputs['Surface'])
        L.data.materials.clear(); L.data.materials.append(mt)
        pfad = os.path.join(ordner, name + '.exr'); sc.render.filepath = pfad
        bpy.ops.render.render(write_still=True); erg.append(pfad)
    for o, h in sichtbar.items(): o.hide_render = h
    sc.render.film_transparent = False; sc.render.image_settings.file_format = 'PNG'
    # Affine Feinlage: Figur (x, z) → Scan (x, z) aus beiden Augen und dem Mund, dann in Bildkoordinaten
    A = np.array([[Q[i, 0], Q[i, 2], 1.0] for i in (0, 1, 3)]); Bx = np.array([Pw[i, 0] for i in (0, 1, 3)]); Bz = np.array([Pw[i, 2] for i in (0, 1, 3)])
    kx = np.linalg.solve(A, Bx); kz = np.linalg.solve(A, Bz)       # x' = kx·(x, z, 1), z' = kz·(x, z, 1)
    # u = (cx − x')/FELD + 0,5 ; v = (z' − cz)/FELD + 0,5
    a_, b_, c_ = -kx[0] / LPS_FELD, -kx[1] / LPS_FELD, (cx - kx[2]) / LPS_FELD + 0.5
    d_, e_, f_ = kz[0] / LPS_FELD, kz[1] / LPS_FELD, (kz[2] - cz) / LPS_FELD + 0.5
    nase_rest = np.hypot(kx @ [Q[2, 0], Q[2, 2], 1] - Pw[2, 0], kz @ [Q[2, 0], Q[2, 2], 1] - Pw[2, 2])
    log('LPS affin: Augen und Mund exakt, Nasenspitze %.1f mm daneben' % (nase_rest * 1000))
    bpy.data.objects.remove(L, do_unlink=True); bpy.data.objects.remove(ko, do_unlink=True)
    return dict(bilder=erg, affin=(a_, b_, c_, d_, e_, f_))


# ───────────────────────────── Materialien und Backen ─────────────────────────────


class Knoten:
    def __init__(s, mat): s.nt = mat.node_tree
    def n(s, typ, **kw):
        k = s.nt.nodes.new(typ)
        for a, w in kw.items(): setattr(k, a, w)
        return k
    def setze(s, ein, x):
        if isinstance(x, bpy.types.NodeSocket): s.nt.links.new(x, ein)
        elif isinstance(x, (tuple, list)) and len(x) == 3 and getattr(ein, 'type', '') == 'RGBA': ein.default_value = (*x, 1)
        else: ein.default_value = x
    def math(s, op, a, b_=0.0):
        k = s.n('ShaderNodeMath', operation=op); s.setze(k.inputs[0], a); s.setze(k.inputs[1], b_); return k.outputs[0]
    def mix(s, f, a, b_, blend='MIX'):
        k = s.n('ShaderNodeMix', data_type='RGBA', blend_type=blend, clamp_result=True)
        s.setze(k.inputs['Factor'], f); s.setze(k.inputs[6], a); s.setze(k.inputs[7], b_); return k.outputs[2]
    def attr(s, name):
        return s.n('ShaderNodeAttribute', attribute_name=name).outputs['Fac']
    def bereich(s, x, a, b_, c=0.0, d=1.0):
        k = s.n('ShaderNodeMapRange', clamp=True); s.setze(k.inputs['Value'], x)
        for i, w in zip(range(1, 5), (a, b_, c, d)): k.inputs[i].default_value = w
        return k.outputs[0]
    def grau(s, c):
        k = s.n('ShaderNodeRGBToBW'); s.setze(k.inputs[0], c); return k.outputs[0]
    def uv(s, name):
        return s.n('ShaderNodeUVMap', uv_map=name).outputs[0]
    def bild(s, pfad, vektor=None, farbe=True, kasten=None):
        k = s.n('ShaderNodeTexImage'); k.image = bpy.data.images.load(pfad, check_existing=True)
        if not farbe: k.image.colorspace_settings.name = 'Non-Color'
        if kasten is not None: k.projection = 'BOX'; k.projection_blend = 0.3
        if vektor is not None: s.setze(k.inputs['Vector'], vektor)
        return k
    def obj(s, mass=1.0):
        tc = s.n('ShaderNodeTexCoord'); m = s.n('ShaderNodeMapping'); s.setze(m.inputs['Vector'], tc.outputs['Object'])
        m.inputs['Scale'].default_value = (1 / mass,) * 3; return m.outputs[0]
    def scan(s, name, mass, karte='diff', farbe=True):
        return s.bild(SCAN(name, karte), s.obj(mass), farbe, kasten=True)
    def kasten(s, x0, x1, z0, z1, vorn=0.0, weich=0.003):
        sep = s.n('ShaderNodeSeparateXYZ'); s.setze(sep.inputs[0], s.n('ShaderNodeTexCoord').outputs['Object'])
        f = s.math('MULTIPLY', s.bereich(sep.outputs[0], x0 - weich, x0 + weich), s.bereich(sep.outputs[0], x1 + weich, x1 - weich))
        f = s.math('MULTIPLY', f, s.math('MULTIPLY', s.bereich(sep.outputs[2], z0 - weich, z0 + weich), s.bereich(sep.outputs[2], z1 + weich, z1 - weich)))
        return s.math('MULTIPLY', f, s.bereich(sep.outputs[1], vorn, vorn + 0.02))
    def flicken(s, grund, farbe_flicken, x0, x1, z0, z1, scan='poly_wool_herringbone', vorn=0.0):
        """Aufgenähter Flicken (D578): anderes Tuch, dunkle Stichnaht am Rand."""
        innen = s.kasten(x0, x1, z0, z1, vorn)
        naht = s.math('SUBTRACT', s.kasten(x0 - 0.004, x1 + 0.004, z0 - 0.004, z1 + 0.004, vorn), innen)
        f = s.mix(innen, grund, stoff(s, scan, 0.30, farbe_flicken))
        return s.mix(s.math('MULTIPLY', naht, 0.8), f, (0.07, 0.06, 0.05)), s.math('ADD', innen, naht)
    def rauschen(s, skala, detail=3.0, rau=0.6, vektor=None):
        k = s.n('ShaderNodeTexNoise'); s.setze(k.inputs['Vector'], vektor if vektor is not None else s.n('ShaderNodeTexCoord').outputs['Object'])
        k.inputs['Scale'].default_value = skala; k.inputs['Detail'].default_value = detail; k.inputs['Roughness'].default_value = rau
        return k.outputs['Fac']
    def kante(s, skala, breite):
        """Feine verzweigte Linien (Äderchen): Voronoi-Kanten, verzerrt."""
        vo = s.n('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE')
        tc = s.n('ShaderNodeTexCoord').outputs['Object']
        verz = s.n('ShaderNodeVectorMath', operation='ADD'); s.setze(verz.inputs[0], tc)
        nn = s.n('ShaderNodeTexNoise'); s.setze(nn.inputs['Vector'], tc); nn.inputs['Scale'].default_value = skala * 0.4
        sk = s.n('ShaderNodeVectorMath', operation='SCALE'); s.setze(sk.inputs[0], nn.outputs['Color']); sk.inputs['Scale'].default_value = 0.6 / skala
        s.setze(verz.inputs[1], sk.outputs[0])
        s.setze(vo.inputs['Vector'], verz.outputs[0]); vo.inputs['Scale'].default_value = skala
        return s.bereich(vo.outputs['Distance'], 0.0, breite, 1.0, 0.0)


def stoff(k, scan, mass, farbe, hell=(0.75, 1.15)):
    """Gewebe: Helligkeit des Scans um die Stofffarbe, dazu grosse Flecken (Wäsche, Sonne)."""
    scan = STOFFE.get(scan, scan)
    t = k.scan(scan, mass)
    g = k.bereich(k.grau(t.outputs['Color']), 0.05, 0.6, hell[0], hell[1])
    flecken = k.bereich(k.rauschen(6.0, 2.0, 0.5), 0.35, 0.75, 0.92, 1.06)
    return k.mix(1.0, farbe, _grau3(k, k.math('MULTIPLY', g, flecken)), 'MULTIPLY')


def stoff_hoehe(k, scan, mass):
    return k.scan(STOFFE.get(scan, scan), mass, 'disp', False).outputs['Color']


def _grau3(k, x):
    c = k.n('ShaderNodeCombineColor')
    for i in range(3): k.setze(c.inputs[i], x)
    return c.outputs[0]


def haut_mischung(k, F):
    """MakeHuman-Häute je Pixel gemischt (alle teilen die MakeHuman-UV `UV_MH`)."""
    uv = k.uv('UV_MH'); f = None; summe = 0.0
    for name, w in F['haut']:
        d = SA('skins', name); png = os.path.join(d, next(x for x in sorted(os.listdir(d)) if x.endswith('.png')))
        t = k.bild(png, uv).outputs['Color']; summe += w
        f = t if f is None else k.mix(w / summe, f, t)
    return f


def mat_koerper(F, M, lps=None, name='Koerper'):
    """Backmaterial für Körper und Kopf: Ausgänge `farbe`, `rau`, `hoehe`, `hautmaske`. Mit `lps` (Bilder in Kopf-UV)
    kommen die Scan-Poren, -Falten und die Farbunruhe hinzu (nur Kopf)."""
    m = bpy.data.materials.new(name); m.use_nodes = True; k = Knoten(m); k.nt.nodes.clear()
    K = F['kleid']
    t = haut_mischung(k, F)
    haut = k.mix(1.0, t, F['hautton'], 'MULTIPLY')
    # Farbunruhe des Scans (Hochpass um 0,5) — Kopf
    deck = None
    if lps:
        a_, b_, c_, d_, e_, f_ = lps['affin']
        sx = k.n('ShaderNodeSeparateXYZ'); k.setze(sx.inputs[0], k.n('ShaderNodeTexCoord').outputs['Object'])
        u = k.math('ADD', k.math('ADD', k.math('MULTIPLY', sx.outputs[0], a_), k.math('MULTIPLY', sx.outputs[2], b_)), c_)
        v = k.math('ADD', k.math('ADD', k.math('MULTIPLY', sx.outputs[0], d_), k.math('MULTIPLY', sx.outputs[2], e_)), f_)
        vec = k.n('ShaderNodeCombineXYZ'); k.setze(vec.inputs[0], u); k.setze(vec.inputs[1], v)
        lr = k.bild(lps['bilder'][0], vec.outputs[0], farbe=False); lf = k.bild(lps['bilder'][1], vec.outputs[0], farbe=False)
        lr.extension = 'CLIP'; lf.extension = 'CLIP'
        sep = k.n('ShaderNodeSeparateColor'); k.setze(sep.inputs[0], lr.outputs['Color'])
        gn = k.n('ShaderNodeSeparateXYZ'); k.setze(gn.inputs[0], k.n('ShaderNodeNewGeometry').outputs['Normal'])
        deck = k.math('MULTIPLY', k.bereich(sep.outputs[2], 0.6, 0.95), k.bereich(gn.outputs[1], 0.25, 0.6))     # Flanken aus
        unruhe = k.n('ShaderNodeVectorMath', operation='SUBTRACT'); k.setze(unruhe.inputs[0], lf.outputs['Color']); unruhe.inputs[1].default_value = (0.5, 0.5, 0.5)
        sk = k.n('ShaderNodeVectorMath', operation='SCALE'); k.setze(sk.inputs[0], unruhe.outputs[0]); k.setze(sk.inputs['Scale'], k.math('MULTIPLY', deck, 0.6 * F['lps']))
        haut = _addiere(k, haut, sk.outputs[0])
    # Rötung (Wangen, Nase, Ohren) — mit Wetter stärker
    roet = k.math('MULTIPLY', k.attr('roetung'), k.bereich(k.rauschen(45.0, 3.0, 0.6), 0.3, 0.7, 0.25 + 0.2 * F['wetter'], 0.5 + 0.3 * F['wetter']))
    haut = k.mix(roet, haut, k.mix(1.0, haut, (1.0, 0.64, 0.60), 'MULTIPLY'))
    # Wetter: Sonne bräunt und rötet Stirn, Nase, Wangenknochen, Nacken, Unterarme
    sonne = k.math('MULTIPLY', k.attr('sonne'), 0.55 * F['wetter'])
    haut = k.mix(sonne, haut, k.mix(1.0, haut, (0.86, 0.66, 0.52), 'MULTIPLY'))
    if F.get('sommersprossen'):
        sp = k.math('MULTIPLY', k.bereich(k.rauschen(260.0, 1.0, 0.5), 0.62, 0.70, 0.0, 0.6 * F['sommersprossen']), k.math('ADD', k.attr('wangen'), k.attr('tzone')))
        haut = k.mix(sp, haut, k.mix(1.0, haut, (0.78, 0.60, 0.46), 'MULTIPLY'))
    # Lider dunkler und rötlicher, Lidrand rosig-nass
    haut = k.mix(k.math('MULTIPLY', k.attr('lid'), 0.35), haut, k.mix(1.0, haut, (0.80, 0.62, 0.62), 'MULTIPLY'))
    haut = k.mix(k.math('MULTIPLY', k.attr('lidrand'), 0.4), haut, k.mix(1.0, haut, (1.0, 0.72, 0.70), 'MULTIPLY'))
    # Lippen: rötlicher, etwas dunkler
    haut = k.mix(k.math('MULTIPLY', k.attr('lippe'), 0.45), haut, k.mix(1.0, haut, (0.85, 0.58, 0.56), 'MULTIPLY'))
    # Äderchen: Schläfen, Lider, Handrücken — blassblau, fein
    adern = k.math('MULTIPLY', k.kante(55.0, 0.035), k.math('ADD', k.math('ADD', k.attr('schlaefe'), k.math('MULTIPLY', k.attr('lid'), 0.6)), k.math('MULTIPLY', k.attr('hand'), 0.8)))
    haut = k.mix(k.math('MULTIPLY', adern, 0.45 * F['adern']), haut, k.mix(1.0, haut, (0.70, 0.74, 0.86), 'MULTIPLY'))
    # Altersflecken mit dem Alter
    alter = F['makro']['age']
    if alter > 0.6:
        fleck = k.math('MULTIPLY', k.bereich(k.rauschen(70.0, 2.0, 0.5), 0.66, 0.74, 0.0, 0.4 * (alter - 0.5)), k.math('ADD', k.attr('m_kopf'), k.attr('hand')))
        haut = k.mix(fleck, haut, k.mix(1.0, haut, (0.72, 0.58, 0.48), 'MULTIPLY'))
    # Stoppeln / Bartschatten
    stoppel = max(F.get('stoppeln', 0.0), 0.55 if F.get('bart') else 0.0)
    if stoppel:
        haut = k.mix(k.math('MULTIPLY', k.attr('bartzone'), stoppel * 0.6), haut, k.mix(1.0, haut, (0.55, 0.52, 0.50), 'MULTIPLY'))
    haut = k.mix(k.math('MULTIPLY', k.attr('haarboden'), 0.55), haut, tuple(np.array(F['haar']['farbe']) * 0.8))
    # Schmutz der Arbeit
    if F.get('schmutz'):
        art, st = F['schmutz']
        fb = dict(russ=(0.16, 0.15, 0.14), staub=(0.78, 0.76, 0.72), erde=(0.40, 0.33, 0.25))[art]
        wo = k.math('ADD', k.math('MULTIPLY', k.attr('hand'), 1.0), k.math('MULTIPLY', k.attr('m_kopf'), 0.45))
        sm = k.math('MULTIPLY', k.math('MULTIPLY', wo, k.bereich(k.rauschen(22.0, 4.0, 0.7), 0.45, 0.75, 0.0, 1.0)), st)
        haut = k.mix(sm, haut, k.mix(1.0, haut, fb, 'MULTIPLY' if art != 'staub' else 'SCREEN'))
    # Kleidung
    oben = stoff(k, K['oben'][0], 0.27, K['oben'][1])
    oben = k.mix(k.bereich(k.rauschen(9.0, 3.0, 0.6), 0.55, 0.8, 0.0, 0.25), oben, tuple(np.array(K['oben'][1]) * 0.65))       # Schweiss, Dunst
    hose = stoff(k, K['hose'][0], 0.30, K['hose'][1])
    if K['unten'] == 'hose':
        hose = k.mix(k.math('MULTIPLY', k.attr('knie'), 0.35), hose, k.mix(1.0, hose, (1.35, 1.30, 1.25), 'MULTIPLY'))   # abgewetzte Knie
    if K.get('flicken_aermel'):
        mx, my, mz = M['oberarm_l']; b_, h_ = K['flicken_aermel']
        oben, _ = k.flicken(oben, K['flicken_aermel_farbe'], mx - b_ / 2, mx + b_ / 2, mz - h_ / 2, mz + h_ / 2, 'rough_linen', my - 0.01)
    schuh = stoff(k, 'leder', 0.40, K['schuh'], (0.7, 1.3))
    if F.get('schmutz'):
        art, st = F['schmutz']; fb = dict(russ=(0.2, 0.19, 0.18), staub=(0.75, 0.73, 0.69), erde=(0.35, 0.29, 0.22))[art]
        dreck = k.math('MULTIPLY', k.bereich(k.rauschen(5.0, 3.0, 0.6), 0.45, 0.8, 0.0, 0.5 * st), 1.0)
        oben = k.mix(dreck, oben, fb); hose = k.mix(k.math('MULTIPLY', dreck, 1.3), hose, fb)
    f = k.mix(k.attr('m_hemd'), haut, oben); f = k.mix(k.attr('m_hose'), f, hose); f = k.mix(k.attr('m_schuh'), f, schuh)
    hautmaske = k.math('SUBTRACT', 1.0, k.math('ADD', k.math('ADD', k.attr('m_hemd'), k.attr('m_hose')), k.attr('m_schuh')))
    hautmaske = k.math('MAXIMUM', 0.0, k.math('SUBTRACT', hautmaske, k.math('MULTIPLY', k.attr('haarboden'), 0.6)))
    # Rauheit: Zonen statt gleichmässig (gemessen D590: Wirt ±0,016, T-Zone ≥ Wange — umgekehrt zur Haut)
    r_haut = k.bereich(k.grau(t), 0.1, 0.8, 0.60, 0.52)
    r_haut = k.math('SUBTRACT', r_haut, k.math('MULTIPLY', k.attr('tzone'), 0.16))
    r_haut = k.math('ADD', r_haut, k.math('MULTIPLY', k.attr('wangen'), 0.06))
    r_haut = k.mix(k.attr('lippe'), _grau3(k, r_haut), (0.36, 0.36, 0.36))
    r_haut = k.mix(k.attr('lidrand'), r_haut, (0.22, 0.22, 0.22))
    r_haut = k.mix(k.math('MULTIPLY', k.attr('haarboden'), 0.8), r_haut, (0.7, 0.7, 0.7))
    r = k.mix(k.attr('m_hemd'), r_haut, (0.92, 0.92, 0.92)); r = k.mix(k.attr('m_hose'), r, (0.95, 0.95, 0.95)); r = k.mix(k.attr('m_schuh'), r, (0.55, 0.55, 0.55))
    # Höhe: Poren und Falten auf der Haut (Kopf: aus dem Scan), Gewebe auf Stoff
    vp = k.n('ShaderNodeTexVoronoi', feature='F1'); k.setze(vp.inputs['Vector'], k.n('ShaderNodeTexCoord').outputs['Object']); vp.inputs['Scale'].default_value = 1500.0
    poren = k.bereich(vp.outputs['Distance'], 0.0, 0.5, -1.0, 0.0)
    wv = k.n('ShaderNodeTexWave', wave_type='BANDS', bands_direction='Z'); k.setze(wv.inputs['Vector'], k.n('ShaderNodeTexCoord').outputs['Object'])
    wv.inputs['Scale'].default_value = 45.0; wv.inputs['Distortion'].default_value = 9.0; wv.inputs['Detail'].default_value = 1.0
    falten = k.math('MULTIPLY', k.bereich(wv.outputs['Fac'], 0.0, 0.3, 1.0, 0.0), k.attr('stirn'))
    h_haut = k.math('SUBTRACT', k.math('MULTIPLY', poren, 0.07), k.math('MULTIPLY', falten, 0.10 * F['falten']))
    if lps:
        scan_fein = k.math('MULTIPLY', k.math('SUBTRACT', sep.outputs[0], 0.5), 0.55 * F['lps'])
        scan_mitte = k.math('MULTIPLY', k.math('SUBTRACT', sep.outputs[1], 0.5), 0.8 * (0.15 + F['falten']) * F['lps'])
        scan = k.math('ADD', scan_fein, scan_mitte)
        # wo der Scan deckt, ersetzt er die gerechneten Poren
        h_haut = k.math('ADD', k.math('MULTIPLY', h_haut, k.math('SUBTRACT', 1.0, deck)), k.math('MULTIPLY', scan, deck))
    unten_scan = K['hose'][0]
    hh = k.math('ADD', k.math('MULTIPLY', h_haut, hautmaske),
                k.math('ADD', k.math('MULTIPLY', stoff_hoehe(k, K['oben'][0], 0.27), k.attr('m_hemd')),
                       k.math('ADD', k.math('MULTIPLY', stoff_hoehe(k, unten_scan, 0.30), k.attr('m_hose')),
                              k.math('MULTIPLY', stoff_hoehe(k, 'leder', 0.40), k.attr('m_schuh')))))
    return m, dict(farbe=f, rau=r, hoehe=hh, hautmaske=hautmaske)


def _addiere(k, a, b_):
    v = k.n('ShaderNodeVectorMath', operation='ADD'); k.setze(v.inputs[0], a); k.setze(v.inputs[1], b_); return v.outputs[0]


ZONEN_KLEID = ('k_weste', 'k_schurz', 'k_hemd', 'k_rock', 'k_tuch', 'k_bund', 'k_hose')


def mat_kleid(F, M):
    """Backmaterial der Hüllen — Zone je Objekt als Attribut `k_*`."""
    m = bpy.data.materials.new('Kleid'); m.use_nodes = True; k = Knoten(m); k.nt.nodes.clear(); K = F['kleid']
    grund = (0.5, 0.5, 0.5); f = grund; r = (0.9, 0.9, 0.9); h = 0.0
    teile = []
    if K.get('weste'):
        w = stoff(k, K['weste'][0], 0.27, K['weste'][1])
        w = k.mix(k.bereich(k.rauschen(14.0, 3.0, 0.6), 0.6, 0.8, 0.0, 0.3), w, k.mix(1.0, w, (1.4, 1.35, 1.25), 'MULTIPLY'))   # abgegriffen
        if K.get('flicken_weste'):
            x0, x1, dz0, dz1 = K['flicken_weste']
            w, _ = k.flicken(w, K['flicken_farbe'], x0, x1, M['taille'] + dz0, M['taille'] + dz1)
        teile.append(('k_weste', w, 0.9, K['weste'][0]))
    if K.get('schurz'):
        S = K['schurz']; s = stoff(k, S['stoff'], 0.27, S['farbe'])
        s = k.mix(k.bereich(k.rauschen(7.0, 3.0, 0.7), 0.55, 0.75, 0.0, 0.45), s, k.mix(1.0, s, (0.55, 0.52, 0.50), 'MULTIPLY'))   # Flecken
        s = k.mix(k.bereich(k.rauschen(3.0, 2.0, 0.5), 0.4, 0.7, 0.0, 0.35), s, k.mix(1.0, s, (1.35, 1.3, 1.2), 'MULTIPLY'))    # ausgewaschen
        teile.append(('k_schurz', s, 0.55 if S['stoff'] == 'rindleder' else 0.85, S['stoff']))
    if K.get('rock'):
        R = K['rock']; s = stoff(k, R['stoff'], 0.30, R['farbe'])
        s = k.mix(k.bereich(k.rauschen(4.0, 2.0, 0.5), 0.45, 0.75, 0.0, 0.3), s, k.mix(1.0, s, (1.25, 1.22, 1.18), 'MULTIPLY'))
        teile.append(('k_rock', s, 0.93, R['stoff']))
    if K.get('tuch'):
        T = K['tuch']; s = stoff(k, T['stoff'], 0.22, T['farbe'])
        teile.append(('k_tuch', s, 0.9, T['stoff']))
    # D594: Hemd/Jacke und Hose sind eigene Schnittteile — Schweiss, Dunst, Flicken und abgewetzte Knie wie bis D590 am Körper
    oben = stoff(k, K['oben'][0], 0.27, K['oben'][1])
    oben = k.mix(k.bereich(k.rauschen(9.0, 3.0, 0.6), 0.55, 0.8, 0.0, 0.25), oben, tuple(np.array(K['oben'][1]) * 0.65))
    if K.get('flicken_aermel'):
        mx, my, mz = M['oberarm_l']; b_, h_ = K['flicken_aermel']
        oben, _ = k.flicken(oben, K['flicken_aermel_farbe'], mx - b_ / 2, mx + b_ / 2, mz - h_ / 2, mz + h_ / 2, 'rough_linen', my - 0.03)
    hose = stoff(k, K['hose'][0], 0.30, K['hose'][1])
    hose = k.mix(k.math('MULTIPLY', k.attr('knie'), 0.35), hose, k.mix(1.0, hose, (1.35, 1.30, 1.25), 'MULTIPLY'))
    if F.get('schmutz'):
        art, st = F['schmutz']; fb = dict(russ=(0.2, 0.19, 0.18), staub=(0.75, 0.73, 0.69), erde=(0.35, 0.29, 0.22))[art]
        dreck = k.bereich(k.rauschen(5.0, 3.0, 0.6), 0.45, 0.8, 0.0, 0.5 * st)
        oben = k.mix(dreck, oben, fb); hose = k.mix(k.math('MULTIPLY', dreck, 1.3), hose, fb)
    teile.append(('k_hemd', oben, 0.92, K['oben'][0]))
    teile.append(('k_hose', hose, 0.95, K['hose'][0]))
    teile.append(('k_bund', stoff(k, K['hose'][0], 0.30, tuple(np.array(K['hose'][1]) * 0.8)), 0.9, K['hose'][0]))
    hoehe = None
    for zone, farbe, rau, scan in teile:
        f = k.mix(k.attr(zone), f, farbe); r = k.mix(k.attr(zone), r, (rau,) * 3)
        hz = k.math('MULTIPLY', stoff_hoehe(k, scan, 0.27), k.attr(zone))
        hoehe = hz if hoehe is None else k.math('ADD', hoehe, hz)
    return m, dict(farbe=f, rau=r, hoehe=hoehe, hautmaske=0.0)


def backen(o, liste, indizes=None):
    """Farbe (Emission, Hautmaske ins Alpha), Rauheit (Emission) und Normale (Tangentenraum, aus dem Höhenrelief) in Bilder
    backen. `liste`: je Materialplatz (Material, Ausgänge, Kante px, Präfix) — ein Backlauf je Karte für alle Plätze."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 1
    sc.render.bake.margin = 8
    o.data.materials.clear()
    for m, *_ in liste: o.data.materials.append(m)
    if indizes is not None: o.data.polygons.foreach_set('material_index', indizes); o.data.update()
    log('Backplätze', o.name, np.bincount([p.material_index for p in o.data.polygons]).tolist())
    ausg = []
    for m, aus, px, praefix in liste:
        k = Knoten(m); ausg.append((k, k.n('ShaderNodeOutputMaterial'), aus, px, praefix))
    bilder = [dict() for _ in liste]
    for name, art, farbraum in (('farbe', 'EMIT', 'sRGB'), ('maske', 'EMIT', 'Non-Color'), ('rau', 'EMIT', 'Non-Color'), ('normal', 'NORMAL', 'Non-Color')):
        for i, (k, out, aus, px, praefix) in enumerate(ausg):
            im = bpy.data.images.new('%s_%s_%d' % (o.name, name, i), px, px, alpha=name == 'farbe', float_buffer=False); im.colorspace_settings.name = farbraum
            tn = k.n('ShaderNodeTexImage'); tn.image = im
            for n_ in k.nt.nodes: n_.select = False
            tn.select = True; k.nt.nodes.active = tn
            for l in list(out.inputs['Surface'].links): k.nt.links.remove(l)
            if art == 'EMIT':
                e = k.n('ShaderNodeEmission'); quelle = dict(farbe=aus['farbe'], rau=aus['rau'], maske=aus['hautmaske'])[name]
                if name == 'maske' and not isinstance(quelle, bpy.types.NodeSocket): quelle = (quelle,) * 3
                elif name == 'maske': quelle = _grau3(k, quelle)
                k.setze(e.inputs['Color'], quelle); k.setze(out.inputs['Surface'], e.outputs[0])
            else:
                bp = k.n('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.6; bp.inputs['Distance'].default_value = 0.0015; k.setze(bp.inputs['Height'], aus['hoehe'])
                p = k.n('ShaderNodeBsdfPrincipled'); k.setze(p.inputs['Normal'], bp.outputs[0]); k.setze(out.inputs['Surface'], p.outputs[0])
            bilder[i][name] = im
        aktiv(o)
        bpy.ops.object.bake(type=art, normal_space='TANGENT', margin=8, use_clear=True)
        log('gebacken', o.name, name)
    for i, (k, out, aus, px, praefix) in enumerate(ausg):
        fb, mk = bilder[i]['farbe'], bilder[i]['maske']
        a = np.zeros(px * px * 4, np.float32); fb.pixels.foreach_get(a); a = a.reshape(-1, 4)
        mm = np.zeros(px * px * 4, np.float32); mk.pixels.foreach_get(mm); a[:, 3] = mm.reshape(-1, 4)[:, 0]
        if a[:, 3].max() < 1e-3: a[:, 3] = 1.0      # keine Haut (Hülle): volles Alpha, sonst lässt der glTF-Export die Karte weg
        fb.pixels.foreach_set(a.ravel())
        for name in ('farbe', 'rau', 'normal'):
            im = bilder[i][name]; im.filepath_raw = '%s-%s.png' % (praefix, name); im.file_format = 'PNG'; im.save()
    return bilder


def mat_spiel(name, bilder=None, farbe=None, alpha=None, doppelt=False, rau=0.6, farbe_rgb=None):
    """Endmaterial für den Export (Principled mit Bildern; glTF-Exporter versteht es)."""
    m = bpy.data.materials.new(name); m.use_nodes = True; k = Knoten(m); nt = k.nt
    p = nt.nodes['Principled BSDF']
    if bilder:
        tf = k.n('ShaderNodeTexImage'); tf.image = bilder['farbe']; k.setze(p.inputs['Base Color'], tf.outputs['Color'])
        bilder['farbe'].alpha_mode = 'CHANNEL_PACKED'      # Alpha trägt die Hautmaske, nicht Deckung
        tr = k.n('ShaderNodeTexImage'); tr.image = bilder['rau']; sep = k.n('ShaderNodeSeparateColor'); k.setze(sep.inputs[0], tr.outputs['Color']); k.setze(p.inputs['Roughness'], sep.outputs[1])
        tn = k.n('ShaderNodeTexImage'); tn.image = bilder['normal']; nm = k.n('ShaderNodeNormalMap'); k.setze(nm.inputs['Color'], tn.outputs['Color']); k.setze(p.inputs['Normal'], nm.outputs[0])
    elif farbe:
        tf = k.n('ShaderNodeTexImage'); tf.image = bpy.data.images.load(farbe, check_existing=True)
        k.setze(p.inputs['Base Color'], tf.outputs['Color'])
        if alpha: k.setze(p.inputs['Alpha'], k.math('GREATER_THAN', tf.outputs['Alpha'], 0.5))     # Maske wie im Spiel (glTF MASK 0,5)
        p.inputs['Roughness'].default_value = rau
    elif farbe_rgb:
        p.inputs['Base Color'].default_value = (*farbe_rgb, 1); p.inputs['Roughness'].default_value = rau
        if alpha is not None: p.inputs['Alpha'].default_value = alpha
    m.use_backface_culling = not doppelt
    return m


def zone_kleid(o, name):
    for kz in ZONEN_KLEID:
        attribut(o, kz, np.full(len(o.data.vertices), 1.0 if kz == name else 0.0))


def ausduennen(o, verhaeltnis):
    aktiv(o)
    d = o.modifiers.new('duenn', 'DECIMATE'); d.ratio = min(1.0, verhaeltnis); d.use_collapse_triangulate = True
    while o.modifiers[0].name != 'duenn': bpy.ops.object.modifier_move_up(modifier='duenn')
    bpy.ops.object.modifier_apply(modifier='duenn')


def dreiecke(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


# ───────────────────────────── Ablauf ─────────────────────────────


def koerper_uv(b, kopf_mi):
    """D594: Nach dem Entfernen der verdeckten Flächen trägt die Körperkarte nur noch Hals, Arme/Hände, Beine und Füsse —
    die Inseln werden neu auf 0…1 gepackt (die MakeHuman-UV bleibt als `UV_MH` zum Lesen der Häute). So reicht eine halb
    so grosse Körperkarte für ähnliche Texeldichte (Grafikspeicher, A-67)."""
    me = b.data; me.uv_layers.active = me.uv_layers[0]
    aktiv(b); bpy.ops.object.mode_set(mode='EDIT')
    bm = bmesh.from_edit_mesh(me); bm.faces.ensure_lookup_table()
    for f in bm.faces: f.select_set(not bool(kopf_mi[f.index]))
    bmesh.update_edit_mesh(me)
    bpy.context.scene.tool_settings.use_uv_select_sync = True
    bpy.ops.uv.pack_islands(udim_source='CLOSEST_UDIM', rotate=True, scale=True, margin=0.004)
    bpy.ops.object.mode_set(mode='OBJECT')


def bauen(name, ordner):
    F = FIGUREN[name]; K = F['kleid']
    leeren()
    arm = held_skelett(F['koerper'])
    b, rig, teile = makehuman(F)
    b.name = 'Koerper'
    anpassen(b, rig, teile, arm)
    nur_koerper(b)
    G = gelenke(arm)
    z, M = zonen(F, b, teile, G)
    nb = kleiden(F, b, z, G)
    for o in [b] + list(teile.values()): binde(o, arm)
    M['oberarm_l'] = tuple((G['upperarm_l'] + G['lowerarm_l']) / 2)
    # D594: Kleidung als Schnittteile, in der Pose `Idle` drapiert (bewohnerstoff.py)
    stoffe, geschlossen, acts = bs.drapieren(sys.modules[__name__], F, b, z, M, G, arm)
    # Ärmelaufschlag (aufgekrempelt) und Hosenbund als Wulst auf dem drapierten Stoff
    oben_o = next(o for o in stoffe if o.name.startswith('Oben'))
    if K['aermel'] < 0.9:
        for seite in ('l', 'r'):
            a0 = np.array(G['lowerarm_' + seite]); a1 = np.array(G['hand_' + seite])
            t0 = M['aermel_ende'] - abs(a0[0]) - 0.012
            co_o = koord(oben_o); mk = (np.sign(co_o[:, 0]) == np.sign(a0[0])) & (np.abs(co_o[:, 0]) > abs(a0[0]) - 0.02)
            r = ring('Aermel_' + seite, oben_o, mk, a0, a1 - a0, t0, 0.045, 0.012); zone_kleid(r, 'k_hemd'); haenge(r, arm); stoffe.append(r)
    hose_o = next((o for o in stoffe if o.name.startswith('Hose')), None)
    if hose_o is not None:
        co_h = koord(hose_o)
        bund = ring('Bund', hose_o, co_h[:, 2] > M['taille'] - 0.06, np.array([G['pelvis'][0], G['pelvis'][1], 0.0]), (0, 0, 1), M['taille'] - 0.012, 0.03, 0.006, n=40)
        zone_kleid(bund, 'k_bund'); haenge(bund, arm); stoffe.append(bund)
    # voller Körper bleibt für die Messung (Durchdringung) bis zur Ausgabe
    voll = b.copy(); voll.data = b.data.copy(); voll.name = 'Koerper_voll'; bpy.context.scene.collection.objects.link(voll); voll.hide_render = True
    schutz = z['kopf'] | z['hand']
    bs.verdeckt_loeschen(sys.modules[__name__], b, geschlossen, schutz)
    kopf_mi = kopf_uv(b)
    koerper_uv(b, kopf_mi)
    # feiner Stoff (Backquelle) und dünnes Kleid (Spiel)
    bpy.ops.object.select_all(action='DESELECT')
    for o in stoffe: o.select_set(True)
    bpy.context.view_layer.objects.active = stoffe[0]; bpy.ops.object.join(); kh = stoffe[0]; kh.name = 'Kleid_hoch'
    for g in list(kh.vertex_groups):
        if g.name == 'pin': kh.vertex_groups.remove(g)
    kl = kh.copy(); kl.data = kh.data.copy(); kl.name = 'Kleid'; bpy.context.scene.collection.objects.link(kl)
    while kl.data.uv_layers: kl.data.uv_layers.remove(kl.data.uv_layers[0])
    erg = dict(F=F, arm=arm, b=b, teile=teile, kleid=kl, kleid_hoch=kh, voll=voll, acts=acts, z=z, M=M, G=G, kopf_mi=kopf_mi)
    karten_backen(erg, ordner)
    nass = augen_nass(b, teile, M)
    # Budget (D594): Körper zuerst (nur noch Sichtbares), dann Haar, der Rest gehört dem Kleid
    if dreiecke(b) > BUDGET['koerper']: ausduennen(b, BUDGET['koerper'] / dreiecke(b))
    haar = haar_und_bart(F, b, G, M)
    rest = BUDGET['lod0'] - 120 - dreiecke(b) - sum(dreiecke(o) for o in teile.values()) - sum(dreiecke(o) for o in nass) - sum(dreiecke(o) for o in haar)
    rest = min(rest, BUDGET['kleid_max'])
    log('Kleid: %d Dreiecke fein, Budget %d' % (dreiecke(kl), rest))
    if dreiecke(kl) > rest: ausduennen(kl, rest / dreiecke(kl))
    kl.data.uv_layers.new(name='UVMap')
    aktiv(kl); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004); bpy.ops.object.mode_set(mode='OBJECT')
    gewichte_uebertragen(kl, kh)
    for mo in list(kl.modifiers): kl.modifiers.remove(mo)
    haenge(kl, arm)
    kk = bs.kleid_backen(sys.modules[__name__], kh, kl, F, M, ordner, BUDGET['huelle_px'], arm, acts['Idle'])
    kl.data.materials.clear(); kl.data.materials.append(mat_spiel('Huelle', kk, doppelt=True))
    hm = mat_spiel('Haar', farbe=erg['haaratlas'], alpha=True, doppelt=True, rau=0.62)
    for o in haar:
        haenge(o, arm); o.data.materials.clear(); o.data.materials.append(hm)
    hh = mat_spiel('Hornhaut', farbe_rgb=(1.0, 1.0, 1.0), alpha=0.05, rau=0.04, doppelt=True)
    tr = mat_spiel('Traene', farbe_rgb=(0.85, 0.62, 0.60), alpha=0.6, rau=0.08, doppelt=True)
    for o in nass:
        haenge(o, arm); o.data.materials.clear(); o.data.materials.append(tr if o.name.startswith('Traene') else hh)
    erg.update(haar=haar, nass=nass)
    # Messung: Stoff im Körper in den Spielclips (am dünnen Kleid, gegen den vollen Körper)
    erg['durchdringung'] = bs.durchdringung(arm, voll, [kl], acts)
    log('Durchdringung', json.dumps(erg['durchdringung']))
    with open(os.path.join(ordner, 'durchdringung.json'), 'w') as f_: json.dump(erg['durchdringung'], f_, indent=1)
    bpy.data.objects.remove(kh, do_unlink=True)
    return erg


def karten_backen(e, ordner):
    F, b = e['F'], e['b']
    os.makedirs(ordner, exist_ok=True)
    lps = lps_uebertragen(F, b, e['kopf_mi'], e['M'], ordner) if F.get('lps') else None
    mk, ak = mat_koerper(F, e['M'], None, 'Koerper')
    mh, ah = mat_koerper(F, e['M'], lps, 'Kopf')
    kb, kk_ = backen(b, [(mk, ak, BUDGET['koerper_px'], os.path.join(ordner, 'koerper')), (mh, ah, BUDGET['kopf_px'], os.path.join(ordner, 'kopf'))], e['kopf_mi'])
    e['haaratlas'] = haaratlas(os.path.join(ordner, 'haar.png'), F, BUDGET['haar_px'] * 2, BUDGET['haar_px'])
    b.data.materials.clear(); b.data.materials.append(mat_spiel('Haut_Kleid', kb)); b.data.materials.append(mat_spiel('Haut_Kopf', kk_))
    b.data.polygons.foreach_set('material_index', e['kopf_mi']); b.data.update()
    # Die MakeHuman-UV wird nach dem Backen nicht mehr gebraucht
    if 'UV_MH' in b.data.uv_layers: b.data.uv_layers.remove(b.data.uv_layers['UV_MH'])
    T = e['teile']
    T['eyes'].data.materials.clear(); T['eyes'].data.materials.append(mat_spiel('Auge', farbe=SA('eyes', 'materials', F['augen'] + '_eye.png'), rau=0.3))
    for art, rau in (('eyebrows', 0.6), ('eyelashes', 0.6)):
        o = T[art]; ordner_a = SA(art, F['braue'] if art == 'eyebrows' else 'eyelashes01')
        if not os.path.isdir(ordner_a): ordner_a = SA(art, sorted(os.listdir(SA(art)))[0])
        png = os.path.join(ordner_a, next(f for f in sorted(os.listdir(ordner_a)) if f.endswith('.png') and 'normal' not in f))
        o.data.materials.clear(); o.data.materials.append(mat_spiel('Braue' if art == 'eyebrows' else 'Wimper', farbe=png, alpha=True, doppelt=True, rau=rau))


def lods(e):
    """LOD0 im Budget, LOD1 als Kopie (stark ausgedünnt, Haarkappe statt Karten, ohne Wimpern, Brauen, Hornhaut)."""
    b, kl = e['b'], e['kleid']
    quellen = [b, kl, e['teile']['eyes']] + [o for o in e['haar'] if o.name in ('Haar_Kopf', 'Haar_Bart', 'Haar_Knoten')]
    l1 = []
    for o in quellen:
        c = o.copy(); c.data = o.data.copy(); c.name = o.name + '_LOD1'; bpy.context.scene.collection.objects.link(c); l1.append(c)
    ausduennen(l1[0], BUDGET['lod1_koerper'] / dreiecke(l1[0])); ausduennen(l1[1], BUDGET['lod1_kleid'] / max(dreiecke(l1[1]), 1))
    for h in l1[3:]: ausduennen(h, 0.5)
    for o in l1: o['lod'] = 1
    e['lod1'] = l1
    lod0 = [b, kl, *e['haar'], *e['nass'], *e['teile'].values()]
    zahl = {o.name: dreiecke(o) for o in lod0 + l1}
    e['zahl'] = zahl
    log('Dreiecke', zahl, 'LOD0 %d, LOD1 %d' % (sum(v for k, v in zahl.items() if not k.endswith('_LOD1')), sum(v for k, v in zahl.items() if k.endswith('_LOD1'))))


def ausgeben(e, pfad):
    arm = e['arm']
    for o in bpy.context.scene.objects: o.select_set(False)
    teile = [e['b'], e['kleid'], *e['haar'], *e['nass'], *e['teile'].values(), *e['lod1']]
    for o in teile + [arm]: o.select_set(True)
    for o in e['lod1']: o.data['lod'] = 1
    os.makedirs(os.path.dirname(pfad), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=pfad, export_format='GLB', use_selection=True, export_skins=True, export_animations=False,
                              export_morph=False, export_extras=True, export_yup=True, export_apply=False, export_image_format='AUTO')
    log('geschrieben', pfad, '%.0f KB' % (os.path.getsize(pfad) / 1024))


def pruefbild(praefix, nur_lod=0):
    """Formprüfung in Cycles (CPU, wenige Proben): ganz und Gesicht, Licht von vorn oben (gleich wie D577)."""
    sc = bpy.context.scene
    for o in sc.objects:
        if o.type == 'MESH': o.hide_render = (o.name.endswith('_LOD1')) != bool(nur_lod)
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'
    sc.render.resolution_x, sc.render.resolution_y = 720, 960
    sc.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.55, 0.58, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.6
    sd = bpy.data.lights.new('sonne', 'SUN'); sd.energy = 3.0; sd.angle = 0.15
    so = bpy.data.objects.new('sonne', sd); sc.collection.objects.link(so); so.rotation_euler = (math.radians(50), 0, math.radians(200))
    kd = bpy.data.cameras.new('kam'); ko = bpy.data.objects.new('kam', kd); sc.collection.objects.link(ko); sc.camera = ko
    ansichten = (('ganz', (0.9, 4.2, 1.05), (0, 0, 0.92), 50), ('gesicht', (0.18, 0.75, 1.70), (0, 0, 1.66), 85),
                 ('hinterkopf', (-0.55, -0.45, 1.78), (0, 0, 1.66), 85), ('fuss', (0.35, 0.9, 0.3), (0.1, 0.05, 0.05), 50),
                 # D594: Rock/Schurz von der Seite, Kopftuch von hinten nah, Gangpose schräg
                 ('seite', (4.3, 0.25, 1.0), (0, 0, 0.88), 50), ('nacken', (-0.10, -0.72, 1.64), (0, -0.03, 1.60), 75),
                 ('gang', (2.9, 3.1, 1.05), (0, 0, 0.92), 50))
    # Kopfhöhe der Figur (Frauen kleiner): Gesichtskamera folgt dem Kopfknochen
    arm = next((o for o in sc.objects if o.type == 'ARMATURE'), None)
    dz = 0.0
    if arm: dz = (arm.matrix_world @ arm.data.bones['Head'].head_local).z + 0.09 - 1.66
    for tag, ort, ziel, linse in ansichten:
        if os.environ.get('BEWOHNER_ANSICHT') and tag not in os.environ['BEWOHNER_ANSICHT'].split(','): continue
        if tag in ('gesicht', 'hinterkopf'): ort = (ort[0], ort[1], ort[2] + dz); ziel = (ziel[0], ziel[1], ziel[2] + dz)
        kd.lens = linse; ko.location = ort
        ko.rotation_euler = (Vector(ziel) - Vector(ort)).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = '%s-%s.png' % (praefix, tag)
        bpy.ops.render.render(write_still=True)
        log('Bild', sc.render.filepath)


if __name__ == '__main__' and ARGS and ARGS[0] == '--glb':
    # Vorher/Nachher aus fertigen Dateien: dieselbe Kamera, dasselbe Licht (D590). D594: `BEWOHNER_POSE=Clip:Bild`
    # stellt die Figur in eine Pose aus den Spielclips (z. B. `Idle:1`, `Walk:12`) — so wie das Spiel sie zeigt.
    bpy.ops.wm.read_factory_settings(use_empty=True)
    pose = os.environ.get('BEWOHNER_POSE')
    if pose:
        clip, bild = pose.split(':')
        q = os.path.abspath(ARGS[1]); z_ = os.path.join(cache(), 'menschen', 'bewohner', '_pose-' + os.path.basename(q))
        if os.path.exists(z_): os.remove(z_)
        bpy.ops.import_scene.gltf(filepath=bs.clips_datei(q, z_))
        arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
        bs.spiele(arm, bpy.data.actions[clip]); bpy.context.scene.frame_set(int(bild))
    else:
        bpy.ops.import_scene.gltf(filepath=ARGS[1])
    pruefbild(ARGS[2], int(os.environ.get('BEWOHNER_LOD', '0')))
elif __name__ == '__main__' and ARGS:
    name = ARGS[0]
    zwischen = os.path.join(cache(), 'menschen', 'bewohner', name)
    e = bauen(name, zwischen)
    lods(e)
    pos = [a for a in ARGS[1:] if not a.startswith('--') and (ARGS.index(a) < 2 or ARGS[ARGS.index(a) - 1] != '--pruef')]
    if '--pruef' not in ARGS or '--auch-datei' in ARGS:
        ausgeben(e, pos[0] if pos else os.path.join(REPO, 'public', 'figuren', 'bewohner', name + '.glb'))
    if '--pruef' in ARGS:
        pruefbild(ARGS[ARGS.index('--pruef') + 1], int(os.environ.get('BEWOHNER_LOD', '0')))
