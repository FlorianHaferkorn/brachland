"""Schneidet LAS/LAZ-Punkte aus einer BVV-Kachel lokal als kompaktes JSON aus."""

import argparse
import hashlib
import json
from pathlib import Path

import laspy
import numpy as np


def ausschneiden(datei: Path, grenzen: list[float]) -> dict:
    """Ausgabeformat je Punkt: Ost, Nord, NHN, Klasse, Punktquelle, GPS, Folge, Anzahl, ausgeblendet."""
    west, sued, ost, nord = grenzen
    if not (np.isfinite(grenzen).all() and west < ost and sued < nord):
        raise ValueError("Ungültige EPSG:25832-Grenzen.")
    auswahl = []
    with laspy.open(datei, laz_backend=laspy.LazBackend.Lazrs) as quelle:
        h = quelle.header
        if not (h.mins[0] <= west < ost <= h.maxs[0] and h.mins[1] <= sued < nord <= h.maxs[1]):
            raise ValueError("Ausschnitt liegt außerhalb der LAS-Kachelgrenzen.")
        crs = h.parse_crs()
        vorzeichen = h.global_encoding.gps_time_type.name
        meta = {
            "datei": datei.name,
            "lasVersion": str(h.version),
            "erstellungsdatum": h.creation_date.isoformat() if h.creation_date else None,
            "gpsZeittyp": vorzeichen,
            "epsgHorizontal": crs.to_epsg() if crs is not None else None,
            "punktformat": h.point_format.id,
            "punktanzahlKachel": h.point_count,
            "skala": h.scales.tolist(),
            "ausschnittEpsg25832": grenzen,
        }
        for punkte in quelle.chunk_iterator(250_000):
            x, y = np.asarray(punkte.x), np.asarray(punkte.y)
            index = (x >= west) & (x <= ost) & (y >= sued) & (y <= nord)
            if np.any(index):
                p = punkte[index]
                reihen = np.column_stack((x[index], y[index], p.z, p.classification,
                    p.point_source_id, p.gps_time, p.return_number, p.number_of_returns, p.withheld))
                auswahl.extend(reihen.tolist())
    with datei.open("rb") as quelle:
        meta["quellSha256"] = hashlib.file_digest(quelle, "sha256").hexdigest()
    if not auswahl:
        raise ValueError("Keine Laserpunkte im Ausschnitt.")
    return {"schema": "brachland-laser-ausschnitt-v1", **meta, "punkte": auswahl}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("datei", type=Path)
    parser.add_argument("--bbox", nargs=4, type=float, required=True, metavar=("WEST", "SUED", "OST", "NORD"))
    args = parser.parse_args()
    print(json.dumps(ausschneiden(args.datei, args.bbox), separators=(",", ":"), allow_nan=False))


if __name__ == "__main__":
    main()
