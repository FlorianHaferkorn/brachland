"""D1767. Die geheftete Aufstellung vor dem Fall auf die Schnittlängen bringen.

Trägt man die Aufstellung des Grundschnitts auf einen fülligeren Körper, liegt der Stoff
über dem Bauch bis 50 % gedehnt. Im Fall hält ihn die Reibung dort fest. Deshalb vorher ohne
Reibung und Gewicht entspannen: Jede Kante sucht ihre Länge im Flachschnitt, die Haut hält dagegen.
"""
from __future__ import annotations

from time import monotonic

import numpy as np


def anlegen(p, v, f, flach, haut, luft, frist, schritte=900, glaette=.30, halt=None, zwang=None):
    """`p` je verschmolzenem Punkt, `haut(punkte)` liefert Abstand und Normale. Längen in m.

    `halt`: Nummern und Orte von Punkten, die an ihrem Platz bleiben sollen (offene Vorderkanten rutschen sonst ohne
    Reibung nach hinten).
    `zwang(q)`: rückt Punkte nach jedem Schritt auf ihre erlaubte Seite zurück, etwa die Hosenbeine (D1818).
    """
    a, b = np.concatenate((f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]])).T
    soll = np.linalg.norm(flach[a]-flach[b], axis=1)
    a, b = v[a], v[b]
    grad = np.bincount(a, minlength=len(p))+np.bincount(b, minlength=len(p))

    def verteile(w):
        return (np.bincount(a, w, len(p))-np.bincount(b, w, len(p)))/grad

    q, tempo = p.copy(), np.zeros_like(p)
    normale = np.zeros_like(p)
    for i in range(schritte):
        if i % 10 == 0:
            if monotonic() > frist:
                break
            # Zwischen den Suchen gilt die Haut als Ebene am nächsten Punkt.
            abstand, normale = haut(q)
            fuss = q-abstand[:, None]*normale
        d = q[b]-q[a]
        fehler = 1-soll/np.maximum(np.linalg.norm(d, axis=1), 1e-9)
        # Falten glätten, zum Ende hin auslaufend.
        gewicht = glaette*(1-i/schritte)
        for k in range(3):
            krumm = verteile(d[:, k])
            tempo[:, k] = .93*tempo[:, k]+.6*verteile(fehler*d[:, k]-gewicht*(krumm[b]-krumm[a]))
        if halt:
            tempo[halt[0]] += .02*(halt[1]-q[halt[0]])
        q += tempo
        tief = np.maximum(0., luft-np.einsum('ij,ij->i', q-fuss, normale))
        q += tief[:, None]*normale
        tempo += tief[:, None]*normale*.5
        if zwang:
            zwang(q)
    laenge = np.linalg.norm(q[b]-q[a], axis=1)/soll-1
    return q, laenge
