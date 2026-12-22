"""Erzeugt einen isolierten BRACHLAND-Spürfuchs. Start siehe Abnahme.md."""
from __future__ import annotations

import argparse
import json
import math
import os
from pathlib import Path
import sys

sys.dont_write_bytecode = True

import bpy
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree


def argumente():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ausgabe", type=Path, required=True)
    return parser.parse_args(sys.argv[sys.argv.index("--") + 1:])


def laden():
    repo = next(p for p in Path(__file__).resolve().parents if (p / "tools/tierframe.py").is_file())
    sys.path.insert(0, str(repo / "tools"))
    # Reproduzierbare Quellenparameter, unabhängig von früheren Tierframe-Proben.
    for name in tuple(os.environ):
        if name.startswith("TIER_"):
            del os.environ[name]
    os.environ["TIER_FELL_TEILER"] = "2"
    import tierframe
    return tierframe


def grundbau(quellbau):
    daten = quellbau()
    for i, (name, punkte, *rest) in enumerate(daten["teile"]):
        if name == "ohr":
            punkte = [(x, y, 0.452 + (z - 0.452) * 0.70, a, b) for x, y, z, a, b in punkte]
        if name == "schwanz":
            punkte = [
                (-0.185, 0.000, 0.318, 0.024, 0.024),
                (-0.262, 0.006, 0.277, 0.027, 0.026),
                (-0.331, 0.012, 0.215, 0.032, 0.030),
                (-0.387, 0.016, 0.145, 0.029, 0.027),
                (-0.427, 0.020, 0.075, 0.020, 0.019),
                (-0.470, 0.023, 0.052, 0.006, 0.007),
            ]
        daten["teile"][i] = (name, punkte, *rest)
    return daten


def material(name, farbe, rauheit, farbattribut=False):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*farbe, 1)
    mat.use_nodes = True
    b = mat.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*farbe, 1)
    b.inputs["Roughness"].default_value = rauheit
    if farbattribut:
        farbe_knoten = mat.node_tree.nodes.new("ShaderNodeVertexColor")
        farbe_knoten.layer_name = "Fellfarbe"
        mat.node_tree.links.new(farbe_knoten.outputs["Color"], b.inputs["Base Color"])
    return mat


def farbwerte(netz, farben):
    attribut = netz.color_attributes.new(name="Fellfarbe", type="FLOAT_COLOR", domain="POINT")
    attribut.data.foreach_set("color", np.column_stack((farben, np.ones(len(farben)))).astype("f").ravel())
    netz.color_attributes.active_color = attribut


def naechste_quellpunkte(punkte):
    baum = KDTree(len(punkte))
    for i, punkt in enumerate(punkte):
        baum.insert(punkt, i)
    baum.balance()
    return baum


def skelett(daten):
    knochen = {}

    def setze(name, kopf, ende, eltern=None):
        knochen[name] = (Vector(kopf[:3]), Vector(ende[:3]), eltern)

    setze("Becken", (-0.120, 0, 0.305), (0.020, 0, 0.316))
    setze("Brust", (0.020, 0, 0.316), (0.185, 0, 0.310), "Becken")
    setze("Hals", (0.185, 0, 0.310), (0.330, 0, 0.400), "Brust")
    setze("Kopf", (0.330, 0, 0.400), (0.480, 0, 0.352), "Hals")
    setze("Kiefer", (0.370, 0, 0.376), (0.480, 0, 0.337), "Kopf")

    teile = {name: p for name, p, *_ in daten["teile"] if name != "ohr"}
    for seite, kuerzel, ohr in zip(("L", "R"), ("l", "r"), (p for name, p, *_ in daten["teile"] if name == "ohr")):
        setze(f"Ohr.{seite}", ohr[0], ohr[-1], "Kopf")
        v0, v1, v2, v3, v4 = teile["v" + kuerzel]
        setze(f"Schulterblatt.{seite}", (0.109, v0[1] * 0.75, 0.359), v0, "Brust")
        setze(f"Oberarm.{seite}", v0, v1, f"Schulterblatt.{seite}")
        setze(f"Unterarm.{seite}", v1, v2, f"Oberarm.{seite}")
        setze(f"Vordermittelfuss.{seite}", v2, v3, f"Unterarm.{seite}")
        setze(f"Vorderzehen.{seite}", v3, v4, f"Vordermittelfuss.{seite}")
        h0, h1, _, h3, h4, h5 = teile["h" + kuerzel]
        setze(f"Oberschenkel.{seite}", h0, h1, "Becken")
        setze(f"Unterschenkel.{seite}", h1, h3, f"Oberschenkel.{seite}")
        setze(f"Hintermittelfuss.{seite}", h3, h4, f"Unterschenkel.{seite}")
        setze(f"Hinterzehen.{seite}", h4, h5, f"Hintermittelfuss.{seite}")
    for i, (a, b) in enumerate(zip(teile["schwanz"], teile["schwanz"][1:]), 1):
        setze(f"Lunte{i}", a, b, "Becken" if i == 1 else f"Lunte{i-1}")
    return knochen


def rig_bauen(knochen):
    daten = bpy.data.armatures.new("Spürfuchs · Skelett")
    rig = bpy.data.objects.new("Spuerfuchs", daten)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    rig.show_in_front = True
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (a, b, eltern) in knochen.items():
        kn = daten.edit_bones.new(name)
        kn.head, kn.tail = a, b
        if eltern:
            kn.parent = daten.edit_bones[eltern]
    bpy.ops.object.mode_set(mode="OBJECT")
    return rig


def gewichte(punkte, felder, knochen):
    """Segmentabstände mit anatomischen Grenzen, bis zu vier Einflüsse."""
    namen = list(knochen)
    p = np.asarray(punkte)
    abstand = np.full((len(p), len(namen)), np.inf)
    for i, (name, (a, b, _)) in enumerate(knochen.items()):
        a, b = np.array(a), np.array(b)
        ab = b - a
        t = np.clip((p - a) @ ab / (ab @ ab), 0.08, 0.92)
        d = np.linalg.norm(p - (a + t[:, None] * ab), axis=1)
        if name.startswith("Lunte"):
            erlaubnis = felder == "schwanz"
        elif name.startswith("Ohr"):
            erlaubnis = (felder == "ohr") & (p[:, 1] * (1 if name.endswith(".L") else -1) > 0)
        elif name == "Kiefer":
            erlaubnis = (felder == "kopf") & (p[:, 0] > 0.38) & (p[:, 2] < 0.357 + (0.46 - p[:, 0]) * 0.27)
            d += 0.007
        elif "." in name:
            kuerzel = ("v" if name.startswith(("Schulter", "Oberarm", "Unterarm", "Vorder")) else "h")
            kuerzel += "l" if name.endswith(".L") else "r"
            erlaubnis = felder == kuerzel
        else:
            erlaubnis = (p[:, 2] > 0.16) | ~np.isin(felder, ("vl", "vr", "hl", "hr"))
            if name == "Kopf":
                erlaubnis &= (p[:, 0] > 0.28)
            if name == "Becken":
                erlaubnis &= (p[:, 0] < 0.12) & (p[:, 0] > -0.24)
            if name == "Brust":
                erlaubnis &= (p[:, 0] > -0.15) & (p[:, 0] < 0.30)
            if name == "Hals":
                erlaubnis &= (p[:, 0] > 0.13) & (p[:, 0] < 0.40)
        abstand[erlaubnis, i] = d[erlaubnis]
    if np.isinf(abstand.min(axis=1)).any():
        raise ValueError("Keine zulässigen Knochen für Teile der Oberfläche")
    ind = np.argsort(abstand, axis=1)[:, :4]
    ds = np.take_along_axis(abstand, ind, axis=1)
    w = np.exp(-(ds - ds[:, :1]) / 0.012)
    w[w < 0.025] = 0
    return ind, w / w.sum(axis=1, keepdims=True)


def haut_binden(objekt, rig, knochen, ind, werte):
    gruppen = [objekt.vertex_groups.new(name=n) for n in knochen]
    for v, (i, w) in enumerate(zip(ind, werte)):
        for gruppe, gewicht in zip(i, w):
            if gewicht > 0:
                gruppen[gruppe].add([v], float(gewicht), "REPLACE")
    mod = objekt.modifiers.new("Anatomische Gewichte", "ARMATURE")
    mod.object = rig
    objekt.parent = rig


def fest_binden(objekt, rig, knochen):
    gruppe = objekt.vertex_groups.new(name=knochen)
    gruppe.add(list(range(len(objekt.data.vertices))), 1, "REPLACE")
    mod = objekt.modifiers.new("Anatomische Gewichte", "ARMATURE")
    mod.object = rig
    objekt.parent = rig


def deckfell(tier, haut, feld, w):
    kopie = haut.copy()
    kopie.data = haut.data.copy()
    kopie.parent = None
    bpy.context.scene.collection.objects.link(kopie)
    kopie.name = "Körper"
    kopie.data.materials.clear()
    kopie.data.materials.append(material("Rost, Creme und Silber · Fell", (0.2, 0.08, 0.022), 0.78, True))
    flora = tier.rausch(feld.P, 97, 1017)
    hell = tier.rausch(feld.P, 190, 101)
    flanke = tier.stufe(np.abs(feld.N[:, 1]), 0.45, 0.97) * tier.stufe(-feld.x, -0.06, 0.19)
    farbe = w["farbe"] * (0.78 + 0.39 * flora[:, None]) * (0.92 + 0.18 * hell[:, None])
    farbe = tier.mische(farbe, np.array([0.37, 0.27, 0.19]), flanke * np.maximum(hell - 0.56, 0) * 0.66)
    lunte = feld.ist("schwanz")
    farbe[lunte] = tier.mische(farbe, np.array([0.052, 0.031, 0.019]), lunte * tier.stufe(feld.z, 0.105, 0.24) * 0.65)[lunte]
    # Fellpolster trägt die Silhouette auch unter den dünnen Grannen.
    polster = w["laenge"] * w["heben"] * (0.63 + 0.17 * flora)
    polster *= 1 - tier.stufe(-feld.z, -0.025, -0.003)
    polster *= np.where(lunte, 0.93, 1)
    auge = np.maximum(feld.nah((0.396, 0.036, 0.409), 0.022), feld.nah((0.396, -0.036, 0.409), 0.022))
    nase = feld.nah((0.490, 0, 0.356), 0.023)
    polster *= (1 - 0.96 * auge) * (1 - 0.89 * nase)
    rost = tier.stufe(farbe[:, 0] - farbe[:, 1], 0.027, 0.104)
    farbe *= 1 - 0.20 * rost[:, None] * np.array([0.3, 0.94, 1.0])
    farbwerte(kopie.data, np.clip(farbe, 0, 1))
    weite = feld.P + feld.N * polster[:, None]
    kopie.data.vertices.foreach_set("co", weite.astype("f").ravel())
    kopie.data.update()
    bpy.context.view_layer.objects.active = kopie
    mod = kopie.modifiers.new("Polygonreduktion", "DECIMATE")
    mod.ratio = 12600 / (2 * len(kopie.data.polygons))
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return kopie, weite, farbe


def haarbaender(name, geometrie, start, richtung, normale, laenge, breite, ansatz, spitze):
    """Drei verjüngte Querschnitte mit vertexgefärbter Spitze je Haarbüschel."""
    vorn = len(geometrie[0])
    punkte, flaechen, farben, wurzeln = geometrie
    quer = richtung.cross(normale).normalized()
    for t, w in ((0, 1), (0.53, 0.67), (0.82, 0.36)):
        p = start + laenge * (richtung * t + normale * (0.40 * t - 0.20 * t * t))
        punkte.extend((p + quer * breite * w, p - quer * breite * w))
        farben.extend([ansatz * (1 - t**3) + spitze * t**3] * 2)
        wurzeln.extend([name] * 2)
    punkte.append(start + laenge * (richtung + normale * 0.20))
    farben.append(spitze)
    wurzeln.append(name)
    flaechen.extend(tuple(vorn + i for i in f) for f in ((0, 1, 3, 2), (2, 3, 5, 4), (4, 5, 6)))


def fellgeometrie(tier, haut, feld, w, weite, farbe, variante, rig, knochen):
    rng = np.random.default_rng(1017 if variante == "Grannen" else 1018)
    baut = ([], [], [], [])
    p, n = feld.P, feld.N
    haut.data.calc_loop_triangles()
    tri = np.asarray([tuple(t.vertices) for t in haut.data.loop_triangles])
    a, b, c = p[tri].transpose((1, 0, 2))
    wahrscheinlichkeit = np.linalg.norm(np.cross(b - a, c - a), axis=1) * w["dichte"][tri].mean(axis=1)
    sensor = variante != "Grannen"
    leicht = variante == "Sensorfell_Leicht"
    if sensor:
        # Der mittlere Kamm folgt einer schrägen Bahn von der linken
        # Halsseite zur Schulter. Dichte und Länge fallen quer zur Bahn ab.
        ursprung = np.array([0.308, 0.047, 0.423])
        achse = np.array([-0.149, 0.008, -0.047])
        t_kamm = np.clip((p - ursprung) @ achse / (achse @ achse), 0, 1)
        distanz = np.linalg.norm(p - (ursprung + t_kamm[:, None] * achse), axis=1)
        kamm = (1 - tier.stufe(distanz, 0.012, 0.039)) * (0.28 + 0.72 * np.sin(np.pi * t_kamm))
        links = feld.nah(tuple(ursprung), 0.048) if leicht else kamm
        rechts = 0 if leicht else 0.045 * feld.nah((0.187, -0.051, 0.366), 0.046)
        maske = (links + rechts) * ~(feld.ist("ohr", "schwanz")) * tier.stufe(n[:, 2], -0.16, 0.65)
        wahrscheinlichkeit *= maske[tri].mean(axis=1)
    else:
        wahrscheinlichkeit *= np.where(feld.ist("schwanz")[tri[:, 0]], 2.2, 1)
    anzahl = 36 if leicht else 520 if sensor else 2250
    for t in tri[rng.choice(len(tri), anzahl, p=wahrscheinlichkeit / wahrscheinlichkeit.sum())]:
        m = rng.dirichlet(np.ones(3))
        normal = Vector(m @ n[t]).normalized()
        lage = Vector(m @ weite[t]) - normal * 0.0014
        strich = Vector(m @ w["fluss"][t])
        strich = (strich - normal * strich.dot(normal)).normalized()
        if strich.length < 0.1:
            continue
        pigment = m @ farbe[t]
        if sensor:
            if leicht:
                laenge = rng.uniform(0.009, 0.019)
                breite = rng.uniform(0.00030, 0.00047)
            else:
                strich = strich.lerp(Vector((-0.93, 0.24, -0.24)), 0.55).normalized()
                laenge = rng.uniform(0.023, 0.039) * (0.70 + 0.40 * (m @ kamm[t]))
                breite = rng.uniform(0.00050, 0.00085)
            tip = np.array([0.073, 0.117, 0.147]) * rng.uniform(0.73, 1.17)
        else:
            laenge = rng.uniform(0.21, 0.76) * float(m @ w["laenge"][t])
            tip = pigment * rng.uniform(0.60, 1.47) + 0.009
            breite = rng.uniform(0.0004, 0.0013)
        if lage.z < 0.003 or lage.z + laenge * (strich.z + normal.z * 0.20) < 0.001:
            continue
        haarbaender(int(t[m.argmax()]), baut, lage, strich, normal, float(laenge), breite, pigment, tip)
    obj = tier.netz(variante, baut[0], baut[1])
    obj.data.materials.append(material(variante, (0.21, 0.09, 0.036), 0.78, True))
    farbwerte(obj.data, np.clip(baut[2], 0, 1))
    wurzeln = np.asarray(baut[3])
    ind, wgt = gewichte(feld.P[wurzeln], np.asarray(feld.namen)[feld.teil[wurzeln]], knochen)
    haut_binden(obj, rig, knochen, ind, wgt)
    return obj


def augenfarbe(obj):
    """Prozedurale Amber-Iris und senkrechte Pupille als GLB-Farbattribut."""
    p = np.asarray([tuple(v.co) for v in obj.data.vertices])
    radius = np.hypot(p[:, 1], p[:, 2])
    iris = np.clip((0.76 - radius) / 0.18, 0, 1) * (p[:, 0] > 0)
    pupille = np.clip((1.12 - np.hypot(p[:, 1] / 0.17, p[:, 2] / 0.47)) / 0.3, 0, 1) * (p[:, 0] > 0)
    gold = np.array([0.32, 0.126, 0.023]) * (0.77 + 0.35 * np.cos(29 * np.arctan2(p[:, 1], p[:, 2])))[:, None]
    farbe = np.array([0.012, 0.008, 0.005]) * (1 - iris[:, None]) + gold * iris[:, None]
    farbe = farbe * (1 - pupille[:, None]) + np.array([0.001, 0.001, 0.001]) * pupille[:, None]
    farbwerte(obj.data, farbe)
    obj.data.materials.clear()
    obj.data.materials.append(material("Bernstein · senkrechte Pupille", (0.25, 0.12, 0.026), 0.24, True))


def aktionen(rig):
    """Zwei In-place-Prüfclips. Nur die Hals-/Luntenpose und das Lippenrelief werden geprüft."""
    szene = bpy.context.scene
    szene.render.fps = 30
    rig.animation_data_create()
    clips = [
        ("Aufmerken", ((0, 0, 0, 0), (12, -5, 2, 0), (27, -2, -3, 0), (60, 0, 0, 0))),
        ("Schnappen_Probe", ((0, 0, 0, 0), (12, 18, 6, 0), (14, -4, -4, 9), (15, 2, -2, 0), (44, 0, 0, 0))),
    ]
    betroffene = ("Hals", "Kopf", "Ohr.L", "Ohr.R", "Kiefer", "Lunte2", "Lunte3", "Lunte4")
    for name, posen in clips:
        aktion = bpy.data.actions.new(name)
        rig.animation_data.action = aktion
        for bild, hals, seite, kiefer in posen:
            winkel = (
                (hals, 0, 0), (-0.30 * hals, 0, seite),
                (-seite * 0.7, 0, hals * 0.28), (seite * 0.3, 0, -hals * 0.35),
                (-kiefer, 0, 0), (0, 0, seite * 1.2), (0, 0, seite * 1.4), (0, 0, seite * 1.7),
            )
            for knochenname, drehung in zip(betroffene, winkel):
                pose = rig.pose.bones[knochenname]
                pose.rotation_mode = "XYZ"
                # Die Achsen des Editknochens sind längs Y; die Bühne dreht um Tierquerachse Y.
                lokal = pose.bone.matrix_local.to_3x3().inverted()
                welt = Vector((0, math.radians(drehung[0]), math.radians(drehung[2])))
                pose.rotation_euler = lokal @ welt
                pose.keyframe_insert(data_path="rotation_euler", frame=bild, group=knochenname)
        spur = rig.animation_data.nla_tracks.new()
        spur.name = name
        spur.strips.new(name, 0, aktion)
        spur.mute = True
        rig.animation_data.action = None
    for name in betroffene:
        rig.pose.bones[name].rotation_euler = (0, 0, 0)
    szene.frame_set(0)


def kamera(ziel, ort, breite, name):
    daten = bpy.data.cameras.new(name)
    cam = bpy.data.objects.new(name, daten)
    bpy.context.scene.collection.objects.link(cam)
    cam.location = ort
    cam.rotation_euler = (Vector(ziel) - cam.location).to_track_quat("-Z", "Y").to_euler()
    daten.type = "ORTHO"
    daten.ortho_scale = breite
    return cam


def studio():
    szene = bpy.context.scene
    szene.render.engine = "CYCLES"
    szene.render.threads_mode = "FIXED"
    szene.render.threads = 2
    szene.cycles.device = "CPU"
    szene.cycles.samples = 24
    szene.cycles.use_denoising = True
    szene.view_settings.view_transform = "AgX"
    szene.render.resolution_x = 1100
    szene.render.resolution_y = 650
    szene.render.resolution_percentage = 100
    if szene.world is None:
        szene.world = bpy.data.worlds.new("Studiowelt")
    szene.world.color = (0.26, 0.26, 0.26)
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -0.002))
    bpy.context.object.name = "Studiosohle"
    bpy.context.object.data.materials.append(material("Studio · warmer Stein", (0.14, 0.116, 0.089), 0.96))
    for name, ort, w, groesse, farbe in (
        ("Hauptlicht", (1.3, 1.35, 1.9), 103, 1.5, (1.0, 0.85, 0.71)),
        ("Gegenlicht", (-0.9, -0.7, 1.2), 64, 0.70, (0.73, 0.83, 1)),
        ("Aufhellung", (0.50, -1.7, 0.70), 36, 1.3, (1, 0.94, 0.86)),
    ):
        daten = bpy.data.lights.new(name, "AREA")
        daten.energy, daten.size, daten.color = w, groesse, farbe
        licht = bpy.data.objects.new(name, daten)
        szene.collection.objects.link(licht)
        licht.location = ort
        licht.rotation_euler = (Vector((0, 0, 0.25)) - licht.location).to_track_quat("-Z", "Y").to_euler()


def auswahl(objekte):
    bpy.ops.object.select_all(action="DESELECT")
    for objekt in objekte:
        objekt.select_set(True)


def exportiere(rig, teile, pfad):
    auswahl([rig, *teile])
    bpy.context.view_layer.objects.active = rig
    # Exportauswahl hat keine Haarkurven, Kameras, Beleuchtung oder alte Assets.
    for spur in rig.animation_data.nla_tracks:
        spur.mute = False
    ergebnis = bpy.ops.export_scene.gltf(
        filepath=str(pfad), export_format="GLB", use_selection=True,
        export_animation_mode="ACTIONS", export_animations=True,
        export_force_sampling=True, export_materials="EXPORT", export_vertex_color="NAME",
        export_vertex_color_name="Fellfarbe", export_all_vertex_colors=False,
    )
    if ergebnis != {"FINISHED"}:
        raise RuntimeError(f"Export fehlgeschlagen: {pfad}")
    for spur in rig.animation_data.nla_tracks:
        spur.mute = True
    rig.animation_data.action = None
    for p in rig.pose.bones:
        p.rotation_euler = (0, 0, 0)
    bpy.context.scene.frame_set(0)


def boden_setzen(teile):
    # Ein gemeinsamer lotrechter Versatz für Quellkörper, Spielhaut und Rig.
    minimum = min(v.co.z for v in teile[0].data.vertices)
    for obj in teile:
        obj.location.z -= minimum
    return minimum


def main():
    ausgabe = argumente().ausgabe.resolve()
    ausgabe.mkdir(parents=True, exist_ok=True)
    namen = ("spuerfuchs-grund.glb", "spuerfuchs-sensor.glb", "spuerfuchs.blend", "bauwerte.json", "spuerfuchs-leicht.glb", "fell-studio.png")
    if any((ausgabe / name).exists() for name in namen):
        raise SystemExit("Ausgabe enthält bereits eine Probe. Einen neuen Ausgabeordner wählen.")
    tier = laden()
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    bpy.context.scene.unit_settings.system = "METRIC"
    original = tier.BAU["spuerfuchs"]
    tier.BAU["spuerfuchs"] = lambda: grundbau(original)
    quelle, zahlen, daten = tier.tier("spuerfuchs", False, kurs=0, saat=1017)
    blend_quelle = list(quelle.children)
    haut = next(o for o in blend_quelle if o.name.endswith("_koerper"))
    feld = tier.Feld(daten, haut.data)
    w = tier.fell_spuerfuchs(feld, False)
    w["fluss"] = feld.fluss + np.array([0, 0, -0.38])
    knochen = skelett(daten)
    rig = rig_bauen(knochen)
    # Drehung um Hochachse: Export glTF +Z rückwärts, die Spielnase zeigt −Z.
    hautspiel, weite, farbe = deckfell(tier, haut, feld, w)
    baum = naechste_quellpunkte(weite)
    idx = np.array([baum.find(v.co)[1] for v in hautspiel.data.vertices])
    ind, werte = gewichte(feld.P[idx], np.array(feld.namen)[feld.teil[idx]], knochen)
    haut_binden(hautspiel, rig, knochen, ind, werte)

    details = []
    dunkel = material("Nasenspiegel · feinrau", (0.010, 0.007, 0.006), 0.32)
    krallen = material("Dunkles Horn", (0.018, 0.013, 0.009), 0.46)
    for objekt in blend_quelle:
        if objekt.type != "MESH" or objekt is haut or objekt.name.startswith("Hornhaut"):
            continue
        o = objekt.copy()
        o.data = objekt.data.copy()
        bpy.context.scene.collection.objects.link(o)
        o.parent = None
        if o.name.startswith("Auge"):
            augenfarbe(o)
        else:
            o.data.materials.clear()
            o.data.materials.append(krallen if o.name.startswith("Kralle") else dunkel)
        kn = "Kopf"
        if o.name.startswith("Kralle"):
            mitte = np.sum([tuple(v.co) for v in o.data.vertices], axis=0) / len(o.data.vertices)
            kn = ("Vorderzehen" if mitte[0] > 0 else "Hinterzehen") + (".L" if mitte[1] > 0 else ".R")
        fest_binden(o, rig, kn)
        details.append(o)
    for seite, bezeichnung in ((1, "vl"), (-1, "vr")):
        v = next(p for name, p, *_ in daten["teile"] if name == bezeichnung)[2]
        o = tier.netz("Afterkralle", *tier.kugel((v[0] + 0.003, v[1] - seite * 0.012, v[2] - 0.008), (0.005, 0.0017, 0.003), 8, 6))
        o.data.materials.append(krallen)
        fest_binden(o, rig, "Vordermittelfuss" + (".L" if seite > 0 else ".R"))
        details.append(o)
    l = fellgeometrie(tier, haut, feld, w, weite, farbe, "Sensorfell_Leicht", rig, knochen)
    g = fellgeometrie(tier, haut, feld, w, weite, farbe, "Grannen", rig, knochen)
    s = fellgeometrie(tier, haut, feld, w, weite, farbe, "Sensorfell", rig, knochen)
    # Alte Fellkurven dienen dem Werkstattbild. Das Sensorfell arbeitet zusätzlich als dünne Geometrie.
    basis = [hautspiel, g, *details]
    boden = boden_setzen([hautspiel, g, l, s, *details])
    rig.rotation_euler.z = math.pi / 2
    aktionen(rig)
    exportiere(rig, basis, ausgabe / namen[0])
    exportiere(rig, [*basis, s], ausgabe / namen[1])
    exportiere(rig, [*basis, l], ausgabe / "spuerfuchs-leicht.glb")

    studio()
    szene = bpy.context.scene
    szene.camera = kamera((0.015, 0, 0.26), (0.43, 2.30, 0.78), 1.19, "Fell · Dreiviertel")
    for o in [*basis, l, s, rig]:
        o.hide_render = True
        o.hide_set(True)
    # Ein zweites Sensorfellobjekt ist auf dem hochauflösenden Sculpt sichtbar.
    sensor_studio = s.copy()
    sensor_studio.data = s.data
    szene.collection.objects.link(sensor_studio)
    sensor_studio.name = "Sensorfell · Werkstatt"
    sensor_studio.parent = quelle
    sensor_studio.modifiers.clear()
    sensor_studio.hide_render = False
    sensor_studio.hide_set(False)
    szene.render.filepath = str(ausgabe / namen[-1])
    bpy.ops.wm.save_as_mainfile(filepath=str(ausgabe / namen[2]))
    bpy.ops.render.render(write_still=True)

    teile = {n: np.array(p)[:, :3] for n, p, *_ in daten["teile"] if n != "ohr"}
    ohr = [np.array(p)[:, :3] for n, p, *_ in daten["teile"] if n == "ohr"][0]
    brust = feld.P[(abs(feld.x - 0.16) < 0.006) & (abs(feld.y) < 0.025) & (feld.z > 0.19)]
    laengen = {
        "Nase_Luntenwurzel_m": round(0.50 - teile["schwanz"][0,0], 4),
        "Luntenmittellinie_m": round(float(np.linalg.norm(np.diff(tier.catmull(teile["schwanz"], 24), axis=0), axis=1).sum()), 4),
        "Ohr_Ansatz_Spitze_m": round(float(np.linalg.norm(ohr[-1] - ohr[0])), 4),
        "Widerrist_ab_Sohle_m": round(float(brust[:, 2].max() - boden), 4),
        "Brusttiefe_m": round(float(np.ptp(brust[:, 2])), 4),
    }
    messung = {
        "blender": bpy.app.version_string, "threads": 2, "geraet": "CPU",
        "quelle": zahlen, "abmessungen": laengen, "knochen": list(knochen),
        "grannenbaender": len(g.data.vertices) // 7, "sensorbaender": len(s.data.vertices) // 7,
        "sensorbaender_leicht": len(l.data.vertices) // 7,
    }
    (ausgabe / "bauwerte.json").write_text(json.dumps(messung, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
