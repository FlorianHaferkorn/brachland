"""Misst kurze Farbsprünge am Wiesen-Asphalt-Übergang in zwei Fahrten aus ortsblick.mjs.

Der Hofknick (Weg 211) behält seine ursprünglichen Messflächen. --ort gerade misst
die beiden Längskanten der Hofzufahrt (Weg 211), --ort west die Wiesenseite der
profilierten Weststraße (Weg 600). Dieselben Weltkoordinaten und Kameratransformationen
gelten für beide Spielstände. Die Messung erfasst auch Wind und Videokompression.

Aufruf: python hofsaumprobe.py vor/ nach/ --ort west --sicht saumfelder.jpg
"""
import argparse
import json
from collections import deque
from pathlib import Path

import cv2
import numpy as np


WEG = np.array(
    [
        [
            [1433.936, 34.087, 409.534],
            [1438.342, 33.977, 407.170],
            [1436.487, 33.947, 403.711],
            [1432.081, 34.098, 406.075],
        ],
        [
            [1433.069, 33.970, 402.708],
            [1435.499, 34.011, 407.078],
            [1438.924, 33.947, 405.174],
            [1436.494, 33.898, 400.804],
        ],
    ]
)


# Gerades Wegstück 211. Spalten von der einen Längskante zur anderen.
GERADE = np.array([
    [[1439.919, 33.846, 398.900], [1442.349, 33.872, 403.270]],
    [[1443.344, 33.812, 396.995], [1445.774, 33.836, 401.365]],
])

# D505. Weg 600: Außenkante mit auslauf=1 und zwei Messlinien innerhalb der
# Straße. Alle Höhen stammen aus den fertigen Asphalt-Dreiecken (Rolle 0).
WEST = np.array([
    [[1360.073, 35.888, 418.428], [1358.973, 35.875, 418.428], [1357.973, 35.854, 418.428]],
    [[1360.510, 35.905, 419.583], [1359.410, 35.881, 419.583], [1358.410, 35.853, 419.583]],
    [[1360.947, 35.901, 420.738], [1359.847, 35.893, 420.738], [1358.847, 35.865, 420.738]],
    [[1361.384, 35.909, 421.894], [1360.284, 35.901, 421.894], [1359.284, 35.877, 421.894]],
    [[1361.821, 35.913, 423.049], [1360.721, 35.906, 423.049], [1359.721, 35.892, 423.049]],
])


def laengsrand(projekt, breite, hoehe, ort):
    welt = GERADE if ort == "gerade" else WEST
    ecken, tiefen = projekt(welt)
    if np.min(tiefen) < 0.3:
        return None
    ecken = np.rint(ecken).astype(np.int32)
    rand = np.zeros((hoehe, breite), np.uint8)
    innen = np.zeros_like(rand)
    seiten = (0, 1) if ort == "gerade" else (0,)
    for seite in seiten:
        cv2.polylines(rand, [np.ascontiguousarray(ecken[:, seite])], False, 1, 12)
    band = np.zeros_like(rand)

    def streifen(kante, richtung, von, bis, maske):
        begrenzung = np.stack([kante + von * richtung, kante + bis * richtung], axis=1)
        pixel, _ = projekt(begrenzung)
        koordinaten = np.rint(pixel).astype(np.int32)
        for a, b in zip(koordinaten[:-1], koordinaten[1:]):
            cv2.fillConvexPoly(maske, np.array([a[0], a[1], b[1], b[0]]), 1)

    for k in seiten:
        quer = welt[:, 1 - k] - welt[:, k]
        einheit = quer / np.linalg.norm(quer[:, [0, 2]], axis=1)[:, None]
        # In Weltmetern, unabhängig vom Bildwinkel und Abstand. Das Band umfasst
        # die Ausblendung des Asphalts und die ersten 10 cm seiner Wiesenflanke.
        streifen(welt[:, k], einheit, -.10, .45, band)
        streifen(welt[:, k], einheit, 1.1, 2.1, innen)
    return {"aussenrand": rand.astype(bool), "uebergangsband": band.astype(bool), "asphaltInnen": innen.astype(bool)}


def kamera(probe, nummer, breite, hoehe):
    punkte = np.array(probe["punkte"])
    t = nummer * (len(punkte) - 1) / (probe["bilder"] - 1)
    k = min(int(t), len(punkte) - 2)
    lage = punkte[k] + (t - k) * (punkte[k + 1] - punkte[k])
    auge = lage[:3]
    vor = lage[3:] - auge
    vor /= np.linalg.norm(vor)
    rechts = np.cross(vor, [0, 1, 0])
    rechts /= np.linalg.norm(rechts)
    hoch = np.cross(rechts, vor)
    brennweite = 0.5 * hoehe / np.tan(np.deg2rad(0.5 * probe["fov"]))

    def projekt(welt):
        relativ = welt - auge
        tiefe = relativ @ vor
        pixel = np.stack(
            [
                breite * 0.5 + brennweite * (relativ @ rechts) / tiefe,
                hoehe * 0.5 - brennweite * (relativ @ hoch) / tiefe,
            ],
            axis=-1,
        )
        return pixel.astype(np.float32), tiefe

    return projekt


def bildfelder(projekt, breite, hoehe):
    polys, tiefe = projekt(WEG)
    if np.min(tiefe) < 0.3:
        return None
    masken = [np.zeros((hoehe, breite), np.uint8) for _ in polys]
    for maske, poly in zip(masken, polys):
        cv2.fillConvexPoly(maske, np.rint(poly).astype(np.int32), 1)
    vereint = np.maximum(*masken)
    innen = cv2.distanceTransform(vereint, cv2.DIST_L2, 5)
    aussen = cv2.distanceTransform(1 - vereint, cv2.DIST_L2, 5)
    doppelt = masken[0] & masken[1]
    # Am gegenüberliegenden Ende läuft jeweils das nächste Asphaltsegment weiter.
    rand = (innen + aussen <= 6).astype(np.uint8)
    for k, a, b in ((0, 0, 1), (1, 2, 3)):
        cv2.line(
            rand,
            tuple(np.rint(polys[k, a]).astype(int)),
            tuple(np.rint(polys[k, b]).astype(int)),
            0,
            18,
        )
    return {
        "ueberlappung": doppelt.astype(bool),
        "aussenrand": rand.astype(bool),
        "asphaltInnen": (innen >= 12) & (doppelt == 0),
    }


def auswerten(vor, nach, sicht, ort="knick"):
    akten = [json.loads((p / "bericht.json").read_text())["probe"] for p in (vor, nach)]
    if akten[0] != akten[1] or len(akten[0].get("punkte", [])) < 2:
        raise ValueError("Die Kamerafahrten müssen dieselben festen Wegpunkte benutzen.")
    videos = [cv2.VideoCapture(str(p / "gang.mp4")) for p in (vor, nach)]
    formate = [
        tuple(
            v.get(k)
            for k in (
                cv2.CAP_PROP_FRAME_WIDTH,
                cv2.CAP_PROP_FRAME_HEIGHT,
                cv2.CAP_PROP_FRAME_COUNT,
                cv2.CAP_PROP_FPS,
            )
        )
        for v in videos
    ]
    if not all(v.isOpened() for v in videos) or formate[0] != formate[1]:
        raise ValueError("Filme fehlen oder Aufnahmeformate verschieden.")
    b, h, anzahl = map(int, formate[0][:3])
    if anzahl != akten[0]["bilder"]:
        raise ValueError("Unvollständiger Film.")
    # Kameraausrichtung auf die lokale Straßenebene, aus den realen Eckhöhen angepasst.
    ecken = {"knick": WEG, "gerade": GERADE, "west": WEST}[ort].reshape(-1, 3)
    mx, mz = (1435, 405) if ort == "knick" else ecken[:, [0, 2]].mean(axis=0)
    design = np.column_stack([ecken[:, 0] - mx, ecken[:, 2] - mz, np.ones(len(ecken))])
    neigung = np.linalg.lstsq(design, ecken[:, 1], rcond=None)[0]
    xz = np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]], float)
    korrespondenzen = np.column_stack(
        [mx + xz[:, 0], xz @ neigung[:2] + neigung[2], mz + xz[:, 1]]
    )
    folge = deque(maxlen=3)
    hist = {
        name: np.zeros((2, 256), np.int64)
        for name in (("ueberlappung",) if ort == "knick" else ("uebergangsband",)) + ("aussenrand", "asphaltInnen")
    }
    bilder = 0
    xx, yy = np.meshgrid(np.arange(b, dtype=np.float32), np.arange(h, dtype=np.float32))
    bildkoordinaten = np.dstack([xx, yy])
    for i in range(anzahl):
        paar = [v.read() for v in videos]
        if not all(ok for ok, _ in paar):
            raise ValueError("Video vor Ende abgebrochen.")
        projekt = kamera(akten[0], i, b, h)
        folge.append(([im for _, im in paar], projekt))
        if len(folge) < 3:
            continue
        (alt, pa), (mitte, pm), (neu, pn) = folge
        felder = bildfelder(pm, b, h) if ort == "knick" else laengsrand(pm, b, h, ort)
        if felder is None or not np.any(felder["ueberlappung" if ort == "knick" else "aussenrand"]):
            continue
        ebenen = [p(korrespondenzen) for p in (pa, pm, pn)]
        if any(np.min(t) < 0.3 for _, t in ebenen):
            continue
        zentrum = ebenen[1][0]
        analog = [cv2.getPerspectiveTransform(zentrum, ebenen[j][0]) for j in (0, 2)]
        gueltig = np.ones((h, b), bool)
        for bewegung in analog:
            q = cv2.perspectiveTransform(bildkoordinaten, bewegung)
            gueltig &= (q[..., 0] > 1) & (q[..., 0] < b - 2) & (q[..., 1] > 1) & (q[..., 1] < h - 2)
        # Außerhalb des sichtbaren Bildes darf eine abgeschnittene Polygonkante kein "Saum" werden.
        gueltig[:8] = False
        gueltig[-8:] = False
        gueltig[:, :8] = False
        gueltig[:, -8:] = False
        if sicht and i == anzahl // 2:
            kontrolle = mitte[0].copy()
            for name, farbe in [("ueberlappung", [10, 0, 170]), ("aussenrand", [0, 140, 150])]:
                if name not in felder:
                    continue
                maske = felder[name] & gueltig
                kontrolle[maske] = (kontrolle[maske] * 0.45 + np.array(farbe)).clip(0, 255)
            if not cv2.imwrite(str(sicht), kontrolle):
                raise OSError(sicht)
        for stand in range(2):
            differenz = []
            for bild, bewegung in zip((alt[stand], neu[stand]), analog):
                probe = cv2.warpPerspective(
                    bild, bewegung, (b, h), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP
                )
                differenz.append(mitte[stand].astype(np.int16) - probe)
            a, n = differenz
            # Farbextrem gegenüber BEIDEN Nachbarn. Einheit: 8-Bit-Kanalwert.
            impuls = np.maximum(np.minimum(a, n), np.minimum(-a, -n)).max(axis=2).clip(0, 255)
            for name, maske in felder.items():
                hist[name][stand] += np.bincount(impuls[gueltig & maske], minlength=256)
        bilder += 1
    for v in videos:
        v.release()

    def werte(zaehler):
        gesamt = int(zaehler.sum())
        if not gesamt:
            raise ValueError("Messfläche nicht sichtbar.")
        return {
            "pixelproben": gesamt,
            "mittel": round(float(zaehler @ np.arange(256) / gesamt), 3),
            "p95": int(np.searchsorted(zaehler.cumsum(), 0.95 * gesamt)),
            "ueber8Prozent": round(float(100 * zaehler[9:].sum() / gesamt), 3),
        }

    return {
        "dreierfolgen": bilder,
        "ebenenausgleichMaxCm": round(float(100 * abs(design @ neigung - ecken[:, 1]).max()), 2),
        **{n: {s: werte(h) for s, h in zip(("vor", "nach"), hs)} for n, hs in hist.items()},
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("vor", type=Path)
    parser.add_argument("nach", type=Path)
    parser.add_argument("--sicht", type=Path)
    parser.add_argument("--ort", choices=("knick", "gerade", "west"), default="knick")
    args = parser.parse_args()
    cv2.setNumThreads(1)
    print(json.dumps(auswerten(args.vor, args.nach, args.sicht, args.ort), ensure_ascii=False, indent=2))
