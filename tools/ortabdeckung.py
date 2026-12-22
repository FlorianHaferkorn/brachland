#!/usr/bin/env python3
"""Fasst das JSON aus ortverfahren.ts inventar --json nach Region zusammen.

Ortszahlen zählen Inventareinträge. Sie messen weder Fläche noch Spielqualität.
Pfad- und Ledgerbefunde stammen aus dem Inventar. Dieses Skript liest nur stdin.
"""

from __future__ import annotations

import json
import sys


def ist_text(wert: object) -> bool:
    return isinstance(wert, str) and bool(wert.strip())


def ist_textliste(wert: object) -> bool:
    return isinstance(wert, list) and all(ist_text(eintrag) for eintrag in wert)


def abdeckung(inventar: object) -> list[dict[str, str | int]]:
    if not isinstance(inventar, list) or not inventar:
        raise ValueError("Erwartet wird eine nicht leere Liste von Regionen.")

    ergebnis = []
    regionen = set()
    for block in inventar:
        if not isinstance(block, dict) or not ist_text(block.get("region")):
            raise ValueError("Regionsobjekt mit gültiger Kennung erwartet.")
        region = block["region"]
        if region in regionen:
            raise ValueError(f"{region}: Region doppelt vorhanden.")
        regionen.add(region)
        orte = block.get("orte")
        if not isinstance(orte, list):
            raise ValueError(f"{region}: Liste der Orte fehlt oder ist ungültig.")

        zaehler = {
            "orte": len(orte),
            "ohne_quellenverweis": 0,
            "zielbild_unzugeordnet": 0,
            "zielbilddatei_fehlt": 0,
            "ohne_akte": 0,
            "ohne_freigabe": 0,
            "freigabeverweis_fehlt_im_ledger": 0,
        }
        kennungen = set()
        for ort in orte:
            if not isinstance(ort, dict) or not ist_text(ort.get("id")):
                raise ValueError(f"{region}: Ortsobjekt mit gültiger ID erwartet.")
            kennung = ort["id"]
            if ort.get("region") != region or kennung in kennungen:
                raise ValueError(f"{region}/{kennung}: falsche Region oder doppelte ID.")
            kennungen.add(kennung)

            for feld in ("quellen", "offen"):
                if not ist_textliste(ort.get(feld)):
                    raise ValueError(f"{region}/{kennung}: {feld} muss eine Textliste sein.")
            for feld in ("akte", "zielbild", "freigabe"):
                if feld not in ort or (ort[feld] is not None and not ist_text(ort[feld])):
                    raise ValueError(f"{region}/{kennung}: {feld} muss Text oder null sein.")

            zaehler["ohne_quellenverweis"] += not ort["quellen"]
            zaehler["zielbild_unzugeordnet"] += ort["zielbild"] is None
            zaehler["zielbilddatei_fehlt"] += "Zielbilddatei fehlt" in ort["offen"]
            zaehler["ohne_akte"] += ort["akte"] is None
            zaehler["ohne_freigabe"] += ort["freigabe"] is None
            zaehler["freigabeverweis_fehlt_im_ledger"] += (
                "Freigabeverweis fehlt im Ledger" in ort["offen"]
            )
        ergebnis.append({"region": region, **zaehler})

    if not any(block["orte"] for block in ergebnis):
        raise ValueError("Das Inventar enthält keine Orte.")
    return ergebnis


def main() -> int:
    try:
        ergebnis = abdeckung(json.load(sys.stdin))
    except (ValueError, RecursionError) as fehler:
        print(f"Ungültiges Ortsinventar: {fehler}", file=sys.stderr)
        return 1
    print(json.dumps(ergebnis, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
