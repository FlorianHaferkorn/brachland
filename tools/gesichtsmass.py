"""
BRACHLAND — Gesichter der Bewohner vermessen (D594): Wie verschieden sind sie, und lesen sich die Frauen als Frauen?

    blender --background --factory-startup --python tools/gesichtsmass.py -- [--modul <bewohnerbau.py>] [--aus bericht.json] [figur …]

Baut je Figur nur den Kopf (MakeHuman mit den Zielen aus `FIGUREN`, an das Spielskelett gepasst — dieselben Schritte
wie `bewohnerbau.py`, ohne Kleidung und Backen) und sucht anthropometrische Messpunkte an der Haut (Farkas-Punkte:
en, ex, n, prn, sn, al, ch, sto, sl, gn, zy, go). Daraus elf Strecken in mm, wie sie die Vergleichsquelle führt:

  **Quelle:** Bravo-Hammett S, Nucci L, Christou T, Aristizabal JF, Kau CH (2020). 3D Analysis of Facial Morphology
  of a Colombian Population Compared to Adult Caucasians. Eur J Dent 14(3):342–351, doi:10.1055/s-0040-1712071,
  Tabellen 5/6 (Vergleichsgruppe Kaukasier aus FaceBase, 3D-Stereophotogrammetrie, Mittel und SD je Geschlecht).

**Abstand zweier Gesichter** = √Σ((aₖ − bₖ)/σₖ)² über die elf Strecken (σ = Mittel der SD von Männern und Frauen).
Für zwei zufällige Menschen gleichen Geschlechts ist jede Differenz ~ N(0, 2σ²), also Abstand²/2 ~ χ²(11), wenn die
Strecken unabhängig wären: 5-%-Quantil des Abstands 3,02, Median 4,55. Die Strecken hängen zusammen (Gesichtsgrösse),
dann ist das wahre 5-%-Quantil kleiner — die Schwelle 3,02 ist also strenger als die Quelle. **Regel D594:** kein
Bewohnerpaar unter 3,02.

**Geschlecht:** log-Likelihood-Verhältnis (Frau gegen Mann) mit den Mitteln und SD der Quelle je Strecke (Normal-
verteilung, unabhängig); > 0 liest sich weiblich. Nur Gesichtsmasse — Kiefer, Brauenbogen, Lippen, Hals stehen in
`bewohnerbau.py` (Ziele) und D594.

`--modul` lädt eine andere Fassung von `bewohnerbau.py` (z. B. D590 aus git) — so entsteht vorher/nachher mit
derselben Messung. Reine Messung, kein Bau.
"""
import bpy, sys, os, json, math, importlib.util
import numpy as np

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
HIER = os.path.dirname(os.path.abspath(__file__))

# Strecke: (Mittel Mann, SD Mann, Mittel Frau, SD Frau) in mm — Bravo-Hammett et al. 2020, Tab. 5/6 (Kaukasier)
QUELLE = {
    'auge (en-ex)':        (28.87, 1.90, 27.91, 1.96),     # Mittel aus rechtem und linkem Auge der Quelle
    'innenwinkel (en-en)': (32.61, 2.89, 31.29, 2.66),
    'jochbein (zy-zy)':    (137.32, 6.20, 131.00, 5.20),
    'nase breit (al-al)':  (36.08, 2.45, 32.52, 2.27),
    'mund (ch-ch)':        (50.71, 3.76, 47.91, 3.37),
    'kiefer (go-go)':      (103.95, 7.34, 96.85, 6.79),
    'mittelgesicht (n-sn)': (56.56, 3.90, 54.69, 3.75),
    'untergesicht (sn-gn)': (72.98, 5.25, 66.43, 4.85),
    'oberlippe (sn-sto)':  (22.48, 2.53, 20.36, 2.50),
    'unterlippe (sto-sl)': (19.13, 2.78, 17.62, 2.23),
    'nase vor (sn-prn)':   (13.93, 3.30, 12.30, 2.78),
}
PUNKTE = {}
SCHWELLE = 3.02          # 5-%-Quantil zufälliger Paare (χ²(11), siehe Kopf)


def lade_modul(pfad):
    spec = importlib.util.spec_from_file_location('bewohnerbau_mess', pfad)
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
    m.REPO = os.path.dirname(HIER)          # eine ältere Fassung liegt woanders; das Skelett kommt aus diesem Checkout
    return m


def messpunkte(bb, b, teile):
    """Farkas-Punkte an der Haut (m, +Y vorn, Z oben, links x < 0)."""
    co = bb.koord(b); dom = bb.dominanz(b)
    kopf = np.isin(dom, ['head', 'Head', 'neck_01'])
    augen = bb.koord(teile['eyes']); wimpern = bb.koord(teile['eyelashes'])
    P = {}
    lips = bb.gewichte(b, 'lips') > 0.3; ohren = bb.gewichte(b, 'ears') > 0.3
    ohr_y = co[ohren, 1].mean()
    for s, sx in (('l', -1), ('r', 1)):
        a = augen[np.sign(augen[:, 0]) == sx]; c = (a.min(0) + a.max(0)) / 2; R = (a[:, 0].max() - a[:, 0].min()) / 2
        d = co - c; r = np.linalg.norm(d, axis=1)
        # Lidspalte: die Wimpern (MakeHuman-Proxy) sitzen auf der Lidkante — innerster und äusserster Wimpernpunkt
        w = wimpern[np.sign(wimpern[:, 0]) == sx]
        P['en_' + s] = w[np.argmin(np.abs(w[:, 0]))]; P['ex_' + s] = w[np.argmax(np.abs(w[:, 0]))]
        P['auge_' + s] = c
    auge_z = (P['auge_l'][2] + P['auge_r'][2]) / 2
    mund = co[lips].mean(0)
    # Mittelprofil: je 1,5 mm Höhe der vorderste Hautpunkt nahe der Mittellinie (Mund- und Nasenhöhle fallen so heraus)
    mitte = kopf & (np.abs(co[:, 0]) < 0.006) & (co[:, 1] > ohr_y)
    idx = np.where(mitte)[0]; fach = np.floor(co[idx, 2] / 0.0015).astype(int); prof = {}
    for i, f in zip(idx, fach):
        if f not in prof or co[i, 1] > co[prof[f], 1]: prof[f] = i
    pr = co[np.array(sorted(prof.values(), key=lambda i: co[i, 2]))]
    # Fächer ohne Vorderfläche (nur Mund-/Nasenhöhle getroffen) fallen weg: mehr als 12 mm hinter dem Nachbarmedian
    med = np.array([np.median(pr[max(0, i - 5):i + 6, 1]) for i in range(len(pr))])
    pr = pr[pr[:, 1] > med - 0.012]
    def band(z0, z1): return pr[(pr[:, 2] > z0) & (pr[:, 2] < z1)]
    def vorderster(z0, z1): q = band(z0, z1); return q[np.argmax(q[:, 1])]
    def tiefster(z0, z1): q = band(z0, z1); return q[np.argmin(q[:, 1])]
    P['prn'] = vorderster(mund[2] + 0.015, auge_z - 0.01)
    P['n'] = tiefster(auge_z - 0.01, auge_z + 0.025)
    P['sn'] = tiefster(mund[2] + 0.006, P['prn'][2] - 0.003)
    P['ls'] = vorderster(mund[2] - 0.002, P['sn'][2] - 0.003)
    P['li'] = vorderster(mund[2] - 0.022, mund[2] - 0.002)
    P['sto'] = tiefster(P['li'][2] + 0.001, P['ls'][2] - 0.001) if len(band(P['li'][2] + 0.001, P['ls'][2] - 0.001)) else (P['li'] + P['ls']) / 2
    cl = co[lips]; P['ch_l'] = cl[np.argmin(cl[:, 0])]; P['ch_r'] = cl[np.argmax(cl[:, 0])]
    # Kinn: Gnathion = vorderster-unterster Punkt der Kinnrundung (45°-Tangente), Labiomentalfalte = tiefster dazwischen
    kinn = band(P['li'][2] - 0.07, P['li'][2] - 0.01)
    P['gn'] = kinn[np.argmax(kinn[:, 1] - kinn[:, 2])]
    P['sl'] = tiefster(P['gn'][2] + 0.004, P['li'][2] - 0.003)
    # Nasenflügel: Querschnitt knapp über sn, je 1,5 mm Breite der vorderste Punkt; der Flügelrand ist die steilste Stufe
    # nach hinten (dahinter beginnt die Wange) — so zählt eine volle Wange nicht zur Nase
    m = kopf & ~ohren & (co[:, 2] > P['sn'][2]) & (co[:, 2] < P['sn'][2] + 0.009) & (co[:, 1] > ohr_y + 0.03)
    for s_, sx in (('l', -1), ('r', 1)):
        q = co[m & (np.sign(co[:, 0]) == sx)]; ax = np.abs(q[:, 0]); fx = np.floor(ax / 0.0015).astype(int)
        vorne = {}
        for i, f in enumerate(fx):
            if f not in vorne or q[i, 1] > q[vorne[f], 1]: vorne[f] = i
        ks = sorted(k for k in vorne if 4 <= k <= 22)
        ys = np.array([q[vorne[k], 1] for k in ks]); dy = np.diff(ys)
        j = int(np.argmin(dy)) if len(dy) else 0
        P['al_' + s_] = q[vorne[ks[j]]] if ks else P['sn']
    m = kopf & ~ohren & (co[:, 2] > auge_z - 0.035) & (co[:, 2] < auge_z - 0.005) & (co[:, 1] > ohr_y + 0.025)
    P['zy_l'] = co[m][np.argmin(co[m, 0])]; P['zy_r'] = co[m][np.argmax(co[m, 0])]
    m = kopf & ~ohren & (co[:, 2] > P['sto'][2] - 0.035) & (co[:, 2] < P['sto'][2] - 0.005) & (co[:, 1] > ohr_y + 0.005) & (co[:, 1] < ohr_y + 0.035)
    P['go_l'] = co[m][np.argmin(co[m, 0])]; P['go_r'] = co[m][np.argmax(co[m, 0])]
    return P


def strecken(P):
    d = lambda a, b: float(np.linalg.norm(P[a] - P[b]) * 1000)
    return {
        'auge (en-ex)': (d('en_l', 'ex_l') + d('en_r', 'ex_r')) / 2,
        'innenwinkel (en-en)': d('en_l', 'en_r'),
        'jochbein (zy-zy)': d('zy_l', 'zy_r'),
        'nase breit (al-al)': d('al_l', 'al_r'),
        'mund (ch-ch)': d('ch_l', 'ch_r'),
        'kiefer (go-go)': d('go_l', 'go_r'),
        'mittelgesicht (n-sn)': d('n', 'sn'),
        'untergesicht (sn-gn)': d('sn', 'gn'),
        'oberlippe (sn-sto)': d('sn', 'sto'),
        'unterlippe (sto-sl)': d('sto', 'sl'),
        'nase vor (sn-prn)': float((P['prn'][1] - P['sn'][1]) * 1000),
    }


def abstand(a, b):
    return math.sqrt(sum(((a[k] - b[k]) / ((QUELLE[k][1] + QUELLE[k][3]) / 2)) ** 2 for k in QUELLE))


def weiblich(a, neutral=None):
    """log-Likelihood Frau gegen Mann (Normalverteilungen der Quelle, unabhängig). Mit `neutral` abgeglichen: Die
    Messpunkte am Netz sind nicht die eines Anthropometers (z. B. liegt der Nasenflügelpunkt am MakeHuman-Netz weiter
    aussen); der neutrale MakeHuman-Kopf (Geschlecht 0,5, Alter 25) wird darum je Strecke auf die Mitte zwischen Mann
    und Frau der Quelle gelegt — eine Annahme, benannt in D594."""
    s = 0.0
    for k, (mm, sm, mf, sf) in QUELLE.items():
        x = a[k] - ((neutral[k] - (mm + mf) / 2) if neutral else 0.0)
        s += (-0.5 * ((x - mf) / sf) ** 2 - math.log(sf)) - (-0.5 * ((x - mm) / sm) ** 2 - math.log(sm))
    return s


REFERENZ = {}


def kopf_bauen(bb, F):
    bb.leeren()
    arm = bb.held_skelett(F['koerper'])
    b, rig, teile = bb.makehuman(F)
    bb.anpassen(b, rig, teile, arm)
    bb.nur_koerper(b)
    return b, teile


def referenz(bb):
    """Messpunkte einmal am neutralen MakeHuman-Kopf suchen (keine Ziele) und als Vertexnummern merken: alle Figuren
    teilen dieselbe Netztopologie, so liegt jeder Punkt bei jeder Figur an derselben anatomischen Stelle (wie MakeHuman-
    Messungen). Nur die Augenwinkel kommen je Figur aus den Wimpern (eigenes Netz)."""
    if REFERENZ: return REFERENZ
    F = dict(koerper='m', makro={}, ziele={}, braue='eyebrow001')
    b, teile = kopf_bauen(bb, F)
    P = messpunkte(bb, b, teile); co = bb.koord(b)
    for k, v in P.items():
        if k.startswith(('en_', 'ex_', 'auge_')): continue
        REFERENZ[k] = int(np.argmin(np.sum((co - v) ** 2, 1)))
    REFERENZ['_strecken'] = strecken(P)
    return REFERENZ


def vermessen(bb, name):
    R = referenz(bb)
    b, teile = kopf_bauen(bb, bb.FIGUREN[name])
    P = messpunkte(bb, b, teile); co = bb.koord(b)
    for k, i in R.items():
        if not k.startswith('_'): P[k] = co[i]
    PUNKTE[name] = {k: [round(float(x) * 1000, 1) for x in v] for k, v in P.items()}
    return strecken(P)


def main():
    modul = os.path.join(HIER, 'bewohnerbau.py'); aus = None; namen = []
    i = 0
    while i < len(ARGS):
        if ARGS[i] == '--modul': modul = ARGS[i + 1]; i += 2
        elif ARGS[i] == '--aus': aus = ARGS[i + 1]; i += 2
        else: namen.append(ARGS[i]); i += 1
    bb = lade_modul(modul)
    namen = namen or list(bb.FIGUREN)
    S = {n: vermessen(bb, n) for n in namen}
    paare = {}
    for i, a in enumerate(namen):
        for b_ in namen[i + 1:]: paare['%s–%s' % (a, b_)] = round(abstand(S[a], S[b_]), 2)
    erg = dict(modul=os.path.basename(modul), schwelle=SCHWELLE,
               strecken={n: {k: round(v, 1) for k, v in s.items()} for n, s in S.items()},
               geschlecht={n: dict(soll=bb.FIGUREN[n]['koerper'], weiblich_llr=round(weiblich(s, REFERENZ['_strecken']), 2), roh=round(weiblich(s), 2)) for n, s in S.items()},
               paare=paare, punkte_mm=PUNKTE, neutral={k: round(v, 1) for k, v in REFERENZ['_strecken'].items()}, kleinster=min(paare.items(), key=lambda kv: kv[1]) if paare else None,
               unter_schwelle=[k for k, v in paare.items() if v < SCHWELLE])
    print('GESICHTSMASS', json.dumps(erg, ensure_ascii=False), flush=True)
    if aus:
        with open(aus, 'w', encoding='utf-8') as f: json.dump(erg, f, indent=1, ensure_ascii=False)


if __name__ == '__main__':
    main()
