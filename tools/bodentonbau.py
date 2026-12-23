"""BRACHLAND — Bodenton schneiden (D579): CC0-Aufnahmen aus OpenGameArt (Herkunft je Datei in assets/HERKUNFT.md,
Abschnitt „Bodenton (D579)“) → public/ton/boden/*.ogg. Je Untergrundklasse ein Band für Schritt, Rolle und Landung
(`content/bodenwirkung.json`).

Schnitt wie `tools/kampftonbau.py`: ab `start` (s) Stille vorn weg (5 ms Vorlauf), Ende nach der Hüllkurve (2 % der
Spitze + 30 ms, höchstens `laengste`), 25 ms Abblende, 2 ms Einblende, Spitze auf −1 dBFS, mono 48 kHz, Opus
32 kbit/s in Ogg (Schritte sind kurz und dumpf; 32 kbit/s halten das Budget).

Aufruf: python3 -I tools/bodentonbau.py <roh-ordner> public/ton/boden
<roh-ordner> enthält die entpackten Pakete als `x_<Paketname ohne Endung>/…` — alle von
opengameart.org/sites/default/files/: [kdd]DifferentSteps_0.zip, Fantozzi-footsteps.7z,
corsica_s-walking_in_snow.7z, water-splash-slime-sfx.zip, 25-CC0-mud-sfx.zip, qubodup-rustle.7z, footsteps.zip
(HaelDB), RPGsounds_Kenney.zip. Braucht ffmpeg (libopus) und numpy."""
import os, subprocess, sys
import numpy as np

ROH, ZIEL = sys.argv[1], sys.argv[2]
SR = 48000
KDD = 'x_[kdd]DifferentSteps_0'
FAN = 'x_Fantozzi-footsteps/Fantozzi-footsteps/flac/Fantozzi-'
SCHNEE = 'x_corsica_s-walking_in_snow/Corsica_S-Walking_in_Snow/Corsica_S-Walking_on_snow_covered_gravel_'
NASS = 'x_water-splash-slime-sfx/'
MATSCH = 'x_25-CC0-mud-sfx/'
LAUB = 'x_qubodup-rustle/rustle/'
HAEL = 'x_footsteps/footsteps/'
KEN = 'x_RPGsounds_Kenney/OGG/'

AUSWAHL = [
    # (Ziel, Quelle relativ zu ROH, Beginn s, längste Dauer s)
    ('gras-schritt-1', KEN + 'footstep00.ogg', 0, 0.3), ('gras-schritt-2', KEN + 'footstep03.ogg', 0, 0.3),
    ('gras-schritt-3', KEN + 'footstep06.ogg', 0, 0.3),
    ('gras-rolle-1', KEN + 'footstep04.ogg', 0, 0.5), ('gras-rolle-2', KEN + 'footstep09.ogg', 0, 0.5),
    ('gras-landung-1', KEN + 'footstep01.ogg', 0, 0.4), ('gras-landung-2', KEN + 'footstep07.ogg', 0, 0.4),

    ('laub-schritt-1', KDD + '/leaves01.ogg', 0, 0.35), ('laub-schritt-2', KDD + '/leaves02.ogg', 0, 0.35),
    ('laub-schritt-3', LAUB + 'rustle09.flac', 0, 0.35),
    ('laub-rolle-1', LAUB + 'rustle05.flac', 0, 0.7), ('laub-rolle-2', LAUB + 'rustle02.flac', 0, 0.5),
    ('laub-landung-1', LAUB + 'rustle01.flac', 0, 0.45), ('laub-landung-2', LAUB + 'rustle08.flac', 0, 0.3),

    ('erde-schritt-1', FAN + 'SandL1.flac', 0, 0.3), ('erde-schritt-2', FAN + 'SandR1.flac', 0, 0.3),
    ('erde-schritt-3', FAN + 'SandL2.flac', 0, 0.3),
    ('erde-rolle-1', FAN + 'SandR2.flac', 0, 0.4), ('erde-rolle-2', FAN + 'SandL3.flac', 0, 0.4),
    ('erde-landung-1', FAN + 'SandR3.flac', 0, 0.4), ('erde-landung-2', FAN + 'SandR1.flac', 0, 0.4),

    ('schlamm-schritt-1', KDD + '/mud02.ogg', 0, 0.35), ('schlamm-schritt-2', MATSCH + 'mud_06.ogg', 0, 0.35),
    ('schlamm-schritt-3', MATSCH + 'mud_08.ogg', 0, 0.35),
    ('schlamm-rolle-1', MATSCH + 'mud_03.ogg', 0, 0.7), ('schlamm-rolle-2', MATSCH + 'mud_07.ogg', 0, 0.6),
    ('schlamm-landung-1', MATSCH + 'mud_05.ogg', 0, 0.5), ('schlamm-landung-2', MATSCH + 'mud_09.ogg', 0, 0.5),

    ('kies-schritt-1', KDD + '/gravel.ogg', 0, 0.32), ('kies-schritt-2', KDD + '/gravel.ogg', 0.34, 0.34),
    ('kies-rolle-1', KDD + '/gravel.ogg', 0, 0.7),
    ('kies-landung-1', KDD + '/gravel.ogg', 0.34, 0.36), ('kies-landung-2', SCHNEE + 'and_ice_04.flac', 0, 0.4),

    ('asphalt-schritt-1', HAEL + 'step_lth1.ogg', 0, 0.25), ('asphalt-schritt-2', HAEL + 'step_lth2.ogg', 0, 0.25),
    ('asphalt-schritt-3', HAEL + 'step_lth4.ogg', 0, 0.25),
    ('asphalt-rolle-1', HAEL + 'step_cloth1.ogg', 0, 0.3), ('asphalt-rolle-2', HAEL + 'step_cloth3.ogg', 0, 0.3),
    ('asphalt-landung-1', HAEL + 'step_lth33.ogg', 0, 0.3), ('asphalt-landung-2', HAEL + 'step_lth4.ogg', 0, 0.3),

    ('holz-schritt-1', KDD + '/wood01.ogg', 0, 0.3), ('holz-schritt-2', KDD + '/wood02.ogg', 0, 0.3),
    ('holz-schritt-3', KDD + '/wood03.ogg', 0, 0.3),
    ('holz-rolle-1', KDD + '/wood03.ogg', 0, 0.35), ('holz-rolle-2', KEN + 'cloth2.ogg', 0, 0.4),
    ('holz-landung-1', KDD + '/wood01.ogg', 0, 0.3), ('holz-landung-2', KDD + '/wood02.ogg', 0, 0.3),

    ('stein-schritt-1', FAN + 'StoneL1.flac', 0, 0.3), ('stein-schritt-2', FAN + 'StoneR2.flac', 0, 0.3),
    ('stein-schritt-3', FAN + 'StoneL3.flac', 0, 0.3),
    ('stein-rolle-1', FAN + 'StoneR1.flac', 0, 0.35), ('stein-rolle-2', KDD + '/stone01.ogg', 0, 0.3),
    ('stein-landung-1', FAN + 'StoneR3.flac', 0, 0.35), ('stein-landung-2', FAN + 'StoneL2.flac', 0, 0.35),

    ('wasser-flach-schritt-1', NASS + 'splash_09.ogg', 0, 0.35), ('wasser-flach-schritt-2', NASS + 'splash_10.ogg', 0, 0.32),
    ('wasser-flach-schritt-3', NASS + 'splash_06.ogg', 0, 0.26),
    ('wasser-flach-rolle-1', NASS + 'splash_14.ogg', 0, 0.55), ('wasser-flach-rolle-2', NASS + 'splash_06.ogg', 0, 0.46),
    ('wasser-flach-landung-1', NASS + 'splash_03.ogg', 0, 0.7), ('wasser-flach-landung-2', NASS + 'splash_12.ogg', 0, 0.7),

    ('wasser-tief-schritt-1', NASS + 'splash_13.ogg', 0, 0.5), ('wasser-tief-schritt-2', NASS + 'splash_12.ogg', 0, 0.5),
    ('wasser-tief-schritt-3', NASS + 'splash_14.ogg', 0, 0.5),
    ('wasser-tief-rolle-1', NASS + 'splash_04.ogg', 0, 0.8),
    ('wasser-tief-landung-1', NASS + 'splash_01.ogg', 0, 1.2), ('wasser-tief-landung-2', NASS + 'splash_04.ogg', 0, 1.0),

    ('schnee-schritt-1', SCHNEE + '04.flac', 0, 0.35), ('schnee-schritt-2', SCHNEE + '07.flac', 0, 0.35),
    ('schnee-schritt-3', SCHNEE + '08.flac', 0, 0.35),
    ('schnee-rolle-1', SCHNEE + '02.flac', 0, 0.6),
    ('schnee-landung-1', SCHNEE + '09.flac', 0, 0.45), ('schnee-landung-2', SCHNEE + '05.flac', 0, 0.38),
]


def lade(p):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


os.makedirs(ZIEL, exist_ok=True)
bericht = []
for ziel, quelle, start, laengste in AUSWAHL:
    x = lade(os.path.join(ROH, quelle))[int(SR * start):]
    a = np.abs(x); w = int(SR * 0.01)
    env = np.convolve(a, np.ones(w) / w, 'same')
    on = max(0, int(np.argmax(env > env.max() * 0.05)) - int(SR * 0.005))
    hinter = np.where(env > env.max() * 0.02)[0]
    ende = min(len(x), int(hinter[-1]) + int(SR * 0.03), on + int(SR * laengste))
    y = x[on:ende].astype(np.float64)
    n = len(y); fade = min(int(SR * 0.025), n // 3)
    y[-fade:] *= np.linspace(1, 0, fade) ** 2
    y[: int(SR * 0.002)] *= np.linspace(0, 1, int(SR * 0.002))
    y *= 10 ** (-1 / 20) / np.abs(y).max()
    aus = os.path.join(ZIEL, ziel + '.ogg')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-',
                    '-c:a', 'libopus', '-b:a', '32k', '-application', 'audio', '-map_metadata', '-1', aus],
                   input=y.astype(np.float32).tobytes(), check=True)
    # Klangmitte (Schwerpunkt des Spektrums) als Messhilfe — gehört wurde in der Cloud nichts.
    spek = np.abs(np.fft.rfft(y)); f = np.fft.rfftfreq(n, 1 / SR)
    mitte = float((spek * f).sum() / max(spek.sum(), 1e-9))
    bericht.append(os.path.getsize(aus) / 1024)
    print(f"{ziel:24s} {n / SR:5.2f} s {os.path.getsize(aus) / 1024:5.1f} KB  Mitte {mitte:6.0f} Hz  ← {quelle} @{start}")
print(f"zusammen {sum(bericht):.0f} KB, {len(bericht)} Dateien")
