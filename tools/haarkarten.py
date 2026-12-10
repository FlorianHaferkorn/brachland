"""D593: Haarkarten aus echten Haarkurven — Blender Hair Curves (eingebaut, frei), orthografisch auf einen Atlas gebacken.

    B=/opt/blender/blender-5.3.0-linux-x64/blender
    $B --background --factory-startup --python tools/haarkarten.py -- <aus.png> [art]     (art: fuchs | bart | kopfhaar)

oder aus einem anderen Blender-Skript: `import haarkarten; haarkarten.atlas(pfad, **HAAR['fuchs'])`.

Bis D591 malte `tierspiel.haaratlas` Strähnen als Linien in NumPy: gerade Stifte, je Spalte 9–13, ohne Büschel — auf der
Karte wirkten sie wie Stacheln (Flo 06.12.2026: schwarze „Stachelbüschel“ an Hals und Brust). Hier sind es Kurven, wie
Fell wächst: viele dünne Haare je Spalte, zum Büschel (Locke) zusammenlaufend, mit Schwung und Fliehhaaren, an der Spitze
verjüngt. Ausgabe: Graustufe (Ansatz 0,8 → Spitze 1,0, die Farbe kommt je Karte aus dem Tier) und Deckung (Alpha). Der Atlas dunkelt nur
wenig ab: die Farbe je Karte ist schon die Fellfarbe der Haut darunter; ein Atlas ab 0,55 machte die Karten fast schwarz
(linear × 0,26 am Ansatz) — genau die dunklen Büschel, über die Flo stolperte.
Gerendert mit Cycles auf der CPU, Emission ohne Licht — die Karte trägt Form und Deckung, kein Licht.

Parameter je Art (`HAAR`): Spalten, Haare je Spalte, Länge (Anteil der Kartenhöhe), Büschel (0 = frei, 1 = zur Spitze
zusammen), Schwung (seitliche Biegung), Locke (Wellen je Haar), Breite (Haardicke in Bildpunkten), Fliehhaare. Für Haar und
Bart der Bewohner (D590) gedacht, dort noch nicht verwendet. Lizenz: eigene Arbeit (CC0).
"""
import math, os, sys

import bpy
import numpy as np

HAAR = {
    # Fuchsgrannen über Unterwolle: dichte Büschel, Spitzen zusammenlaufend, leicht geschwungen
    'fuchs': dict(spalten=4, haare=220, laenge=(0.55, 0.97), bueschel=0.55, schwung=0.10, locke=0.0, breite=1.6, flieh=0.06, saat=593),
    # Vorschlag für Bewohner (nicht benutzt): Bart kraus und kurz, Kopfhaar lang und glatt
    'bart': dict(spalten=4, haare=260, laenge=(0.45, 0.9), bueschel=0.35, schwung=0.12, locke=2.5, breite=1.4, flieh=0.10, saat=594),
    'kopfhaar': dict(spalten=4, haare=300, laenge=(0.75, 0.99), bueschel=0.45, schwung=0.06, locke=0.4, breite=1.2, flieh=0.04, saat=595),
}


def strang_punkte(rng, x0, breite_spalte, laenge, bueschel, schwung, locke, flieh, n=12):
    """Ein Haar: Wurzel unten (y = 0) in der Spalte gestreut, Spitze oben. Büschel ziehen die Spitzen zur Spaltenmitte."""
    mitte = x0 + breite_spalte / 2
    wx = mitte + rng.normal(0, breite_spalte * 0.20)
    lg = rng.uniform(*laenge)
    zu = bueschel * (0.4 if rng.random() < flieh else 1.0)
    bieg = rng.normal(0, schwung); ph = rng.uniform(0, 2 * math.pi)
    t = np.linspace(0, 1, n)
    x = wx + (mitte + bieg * 0.5 * breite_spalte * 4 - wx) * zu * t ** 1.5 + bieg * t * t * breite_spalte * 2
    if locke: x = x + np.sin(t * locke * 2 * math.pi + ph) * breite_spalte * 0.05 * t
    y = t * lg
    return np.column_stack([np.clip(x, x0 + 1e-3, x0 + breite_spalte - 1e-3), np.zeros(n), y])


def atlas(pfad, spalten=4, haare=220, laenge=(0.55, 0.97), bueschel=0.55, schwung=0.10, locke=0.0, breite=1.6, flieh=0.06,
          saat=593, B=256, H=512, proben=16):
    """Rendert den Haaratlas (B × H, RGBA) nach `pfad`. Raum: Breite 1 = B Bildpunkte, Höhe H/B."""
    rng = np.random.default_rng(saat)
    alt = bpy.context.window.scene if bpy.context.window else bpy.context.scene
    sc = bpy.data.scenes.new('haarkarten')
    hoehe = H / B; bs = 1.0 / spalten
    cv = bpy.data.hair_curves.new('haare'); n = 12
    zahl = spalten * haare; cv.add_curves([n] * zahl)
    P = []; R = []; I = []
    px = 1.0 / B
    for s in range(spalten):
        for _ in range(haare):
            p = strang_punkte(rng, s * bs, bs, laenge, bueschel, schwung, locke, flieh, n); p[:, 2] *= hoehe
            P.append(p); t = np.linspace(0, 1, n)
            R.append(breite * px * 0.5 * (1 - 0.85 * t ** 1.4)); I.append(t)
    cv.attributes['position'].data.foreach_set('vector', np.vstack(P).astype(np.float32).ravel())
    r = cv.attributes.get('radius') or cv.attributes.new('radius', 'FLOAT', 'POINT'); r.data.foreach_set('value', np.concatenate(R).astype(np.float32))
    o = bpy.data.objects.new('haare', cv); sc.collection.objects.link(o)
    m = bpy.data.materials.new('haar'); m.use_nodes = True; nt = m.node_tree
    for k in list(nt.nodes): nt.nodes.remove(k)
    ci = nt.nodes.new('ShaderNodeHairInfo'); mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs['To Min'].default_value = 0.80; mr.inputs['To Max'].default_value = 1.0
    nt.links.new(ci.outputs['Intercept'], mr.inputs['Value'])
    em = nt.nodes.new('ShaderNodeEmission'); nt.links.new(mr.outputs['Result'], em.inputs['Strength'])
    em.inputs['Color'].default_value = (1, 1, 1, 1)
    out = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    cv.materials.append(m)
    cam = bpy.data.objects.new('kamera', bpy.data.cameras.new('kamera')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = hoehe
    cam.location = (0.5, -3.0, hoehe / 2); cam.rotation_euler = (math.pi / 2, 0, 0)
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = proben; sc.cycles.use_denoising = False
    sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ.get('TIER_SPIEL_FAEDEN', '2'))
    sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'
    sc.render.resolution_x, sc.render.resolution_y = B, H; sc.render.filter_size = 0.8
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    w = bpy.data.worlds.new('schwarz'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.0
    roh = pfad + '.roh.png'; sc.render.filepath = roh
    bpy.ops.render.render(write_still=True, scene=sc.name)
    img = bpy.data.images.load(roh); A = np.empty(B * H * 4, np.float32); img.pixels.foreach_get(A); A = A.reshape(H, B, 4)
    # Vormultipliziert → Grauwert je Haar; leere Stellen mit dem Verlauf füllen (sonst blutet beim Filtern Schwarz in den Rand)
    al = A[:, :, 3]; L = np.where(al > 0.02, A[:, :, 0] / np.maximum(al, 1e-3), 0)
    yy = np.arange(H)[::-1][:, None] / H   # Bildzeile 0 = unten in Blender-Pixeln
    L = np.where(al > 0.02, np.clip(L, 0.75, 1.0), 0.80 + 0.20 * np.broadcast_to(yy, L.shape))
    A[:, :, 0] = A[:, :, 1] = A[:, :, 2] = L; A[:, :, 3] = np.clip(al * 1.15, 0, 1)
    img2 = bpy.data.images.new('haaratlas', B, H, alpha=True); img2.pixels.foreach_set(A.ravel())
    img2.filepath_raw = pfad; img2.file_format = 'PNG'; img2.save()
    bpy.data.images.remove(img); os.remove(roh)
    bpy.data.objects.remove(o); bpy.data.objects.remove(cam); bpy.data.scenes.remove(sc)
    print('HAARKARTEN %s: %d Haare in %d Spalten, Deckung im Mittel %.2f' % (os.path.basename(pfad), zahl, spalten, float(al.mean())))
    return img2


if __name__ == '__main__' and '--' in sys.argv:
    a = sys.argv[sys.argv.index('--') + 1:]
    atlas(a[0], **HAAR[a[1] if len(a) > 1 else 'fuchs'])
