"""
BRACHLAND — Haltung aus einer Bewegungsaufnahme (D953): gemessene Gelenke und Klinge → Posenfelder der Waffenclips.
**Nicht im Gate.** Schwester von `videohaltung.py`: Hier ist die Tiefe gemessen und nicht geschätzt.

  python3 -I tools/aufnahmehaltung.py packe <animation_data.zip> <aus.npz>
  python3 -I tools/aufnahmehaltung.py baue  <aus.npz> <auftrag.json> <probe.json>      dann  PROBE=<probe.json> … tools/clipnachbau.py

Quelle: „Touché: Data-Driven Interactive Sword Fighting in Virtual Reality“, Dehesa, Vidler, Lutteroth, Padget, CHI 2020,
University of Bath Research Data Archive, https://researchdata.bath.ac.uk/754/, **CC BY 4.0** — Namensnennung ist Pflicht,
sobald ein Clip daraus ausgeliefert wird. Die Daten bleiben ausserhalb des Repos.

Raum der Aufnahme: cm, z hoch, linkshändig; 30 Bilder je Sekunde; beide Hände am Griff, linker Fuss vorn. Hier: rechts, vorn, hoch in Metern.
Auftrag: { clips: [{ name, aufnahme, spiegeln, takt [[aufnahmebild, clipbild], …], ende, fuss_r, fuss_l, treffer }] }.
Die Aufnahmen sind **Paraden**, keine Hiebe: Im schnellsten Bild zeigt die Klinge höchstens 0,44 nach vorn (gemessen 23.12.2026).
`spiegeln` tauscht links und rechts samt Händen: Aus dem Schwung von links wird einer von rechts, der rechte Fuss steht dann vorn.
"""
import json, math, sys, zipfile
import numpy as np

RIG = dict(huefte_h=0.962, rumpf=0.40, arm=0.446, schulter=0.115, huefte_v=-0.032, neig0=-1.6)   # Wanderin, wie `videohaltung.py`
einheit = lambda v: v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))


def packe(quelle, ziel):
    import csv, io
    z = zipfile.ZipFile(quelle); aus, J = {}, None
    for i in z.infolist():
        if not i.filename.endswith('.CSV'): continue
        with z.open(i) as f: zeilen = list(csv.reader(io.TextIOWrapper(f, 'utf8')))
        k = zeilen[0]; J = J or list(dict.fromkeys(c.split(':')[0] for c in k if not c.startswith(':')))
        s = [k.index(f'{j}:cs:position:{a}') for j in J for a in 'xyz']
        if len(zeilen) > 30: aus[i.filename.split('swd_static_')[-1][:-4] + '_p'] = np.array([[float(q[c]) for c in s] for q in zeilen[1:]], 'f4').reshape(-1, len(J), 3)
    np.savez_compressed(ziel, gelenke=np.array(J), **aus)


def lies(D, c):
    J = list(D['gelenke']); P = D[c['aufnahme'] + '_p'].astype(float) / 100
    hl, hr = P[:, J.index('l_leg')], P[:, J.index('r_leg')]
    s = 1 if np.median((hl - hr)[:, 0]) > 0 else -1
    Q = np.stack([-s * P[..., 0], s * P[..., 1], P[..., 2]], -1)
    g = {j: Q[:, i].copy() for i, j in enumerate(J)}
    g['klinge'] = einheit(g['r_weapon_01'] - g['r_wrist'])
    if c.get('spiegeln'):
        for v in g.values(): v[:, 0] *= -1
        for j in J:
            if j.startswith('l_'): g[j], g['r_' + j[2:]] = g['r_' + j[2:]], g[j]
        # Die Hände tauschen am Griff nicht: rechts bleibt vorn an der Parierstange, links am Knauf.
        g['r_wrist'], g['l_wrist'] = g['l_wrist'], g['r_wrist']
    return g


def baue(npz, auftrag, ziel):
    D = np.load(npz); A = json.load(open(auftrag)); aus = []
    for c in A['clips']:
        g = lies(D, c); T = np.array(c['takt'], float); keys = [[1, 'stand']]
        arm = np.median(np.linalg.norm(g['r_arm'] - g['r_elbow'], axis=1) + np.linalg.norm(g['r_elbow'] - g['r_wrist'], axis=1))
        ruhe_h = np.percentile(g['COG'][:, 2], 98)
        fuss = (g['r_ball'] + g['l_ball']) / 2
        for cb in range(int(T[0][1]), int(T[-1][1]) + 1):
            f = np.interp(cb, T[:, 1], T[:, 0]); i = int(f); t = f - i
            q = {k: v[i] * (1 - t) + v[min(len(v) - 1, i + 1)] * t for k, v in g.items()}
            fm = fuss[i] * (1 - t) + fuss[min(len(fuss) - 1, i + 1)] * t
            sch, bek = q['r_arm'] - q['l_arm'], q['r_leg'] - q['l_leg']
            dr, br = math.atan2(sch[1], sch[0]), math.atan2(bek[1], bek[0])
            mitte = (q['r_arm'] + q['l_arm']) / 2; w = mitte - q['COG']
            nv = math.atan2(w[1], w[2])
            kv = float(np.clip(q['COG'][1] - fm[1], -.15, .2)) * .8 + c.get('koerper_v', 0); kh = min(0, (q['COG'][2] - ruhe_h) * RIG['huefte_h'] / ruhe_h) + c.get('koerper_h', -.06)
            brust = np.array([0, RIG['huefte_v'] + kv, RIG['huefte_h'] + kh]) + RIG['rumpf'] * np.array([0, math.sin(nv), math.cos(nv)])
            hand = brust + RIG['schulter'] * np.array([math.cos(dr), math.sin(dr), 0]) + (q['r_wrist'] - q['r_arm']) * RIG['arm'] / arm
            r3 = lambda v: [round(float(z), 3) for z in v]
            keys.append([cb, dict(hand=r3(hand), richt=r3(einheit(q['klinge'])), zwei='messer', rumpf=[round(math.degrees(dr), 1), round(math.degrees(nv) - RIG['neig0'], 1)],
                                  huefte=round(math.degrees(br), 1), koerper=r3((kv, kh)), fuss_r=c['fuss_r'], fuss_l=c['fuss_l'])])
        if c.get('ende'): keys.append([c['ende'], 'stand'])          # ohne `ende` bleibt das letzte Bild stehen (Block)
        aus.append(dict(name=c['name'], grund='Messer_Stand', art='einmal', achse='messer', treffer=c.get('treffer', [0, 0]), schluessel=keys))
        for b, k in keys: print(c['name'], b, k if isinstance(k, str) else [k[x] for x in ('hand', 'richt', 'rumpf', 'huefte', 'koerper')])
    json.dump(dict(hiebe=aus), open(ziel, 'w'), indent=1)


if __name__ == "__main__":
    dict(packe=packe, baue=baue)[sys.argv[1]](*sys.argv[2:])
