"""Statische Kleidung in Blender 5.2 prüfen und ohne Körper exportieren."""
from __future__ import annotations

from array import array
from collections.abc import Callable
import os
from math import ceil, cos, floor, hypot, radians, sin
from pathlib import Path
from random import Random
from struct import pack
from time import monotonic
from zlib import compress, crc32

import bpy
from mathutils import Matrix, Vector


def zwischenbild(ordner: Path, nummer: int, punkte, flaechen, log: Callable[[str], None],
                 *, hose: bool = False) -> None:
    """Frontansicht der Stoffmitte. Der laufende Blender-Cache bleibt unberührt."""
    beginn = monotonic()
    datei = ordner / f'stufe-{nummer}.png'
    try:
        breite, hoehe = (320, 480) if hose else (480, 320)
        mitte = .60 if hose else 1.2
        # Blick entlang +Y. Gleicher Maßstab für alle regulären Stadien,
        # bei Ausreißern den ganzen Stoff einschließlich Fehler zeigen.
        ort = punkte.tolist()
        mass = min(450. if hose else 340., (breite/2-6) / max(.01, max(abs(x) for x, _, _ in ort)),
                   (hoehe/2-6) / max(.01, max(abs(z-mitte) for _, _, z in ort)))
        bild = [(breite/2+x*mass, hoehe/2+(mitte-z)*mass, y*mass) for x,y,z in ort]
        tiefe = [float('inf')] * (breite*hoehe)
        zeilen = [bytearray([0] + [92]*breite) for _ in range(hoehe)]
        for i,j,k in flaechen:
            x,y,z = bild[i]
            a,b,c = bild[j]
            d,e,f = bild[k]
            links, rechts = ceil(min(x,a,d)), floor(max(x,a,d))
            oben, unten = ceil(min(y,b,e)), floor(max(y,b,e))
            if links > rechts or oben > unten:
                continue
            a,b,c = a-x,b-y,c-z
            d,e,f = d-x,e-y,f-z
            nx,ny,nz = b*f-c*e, c*d-a*f, a*e-b*d
            if abs(nz) < 1e-10:
                continue
            # Diffuses Licht von links oben, beidseitig auf der dünnen Bahn.
            licht = (.6*nx + .48*ny + .64*nz) / hypot(nx,ny,nz)
            grau = int(122 + 113*max(0., licht if nz > 0 else -licht))
            for v in range(oben, unten+1):
                for u in range(links, rechts+1):
                    r = ((u-x)*e - (v-y)*d) / nz
                    s = ((v-y)*a - (u-x)*b) / nz
                    if r >= 0 and s >= 0 and r+s <= 1:
                        p = v*breite + u
                        wert = z + r*c + s*f
                        if wert < tiefe[p]:
                            tiefe[p] = wert
                            zeilen[v][u+1] = grau

        # 8-Bit-Graustufen-PNG, Filterbyte 0 vor jeder Zeile.
        def block(art: bytes, daten: bytes) -> bytes:
            return pack('>I', len(daten)) + art + daten + pack('>I', crc32(art+daten))

        kopf = pack('>2I5B', breite, hoehe, 8, 0, 0, 0, 0)
        datei.write_bytes(b'\x89PNG\r\n\x1a\n' + block(b'IHDR', kopf)
                           + block(b'IDAT', compress(b''.join(zeilen))) + block(b'IEND', b''))
        log(f'{datei.name} in {monotonic()-beginn:.2f} s, {mass:.1f} Pixel/m')
    except Exception as fehler:
        log(f'{datei.name} fehlgeschlagen ({fehler!r})')


def _material(name: str, farbe: tuple[float, float, float], rauheit: float) -> bpy.types.Material:
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.diffuse_color = (*farbe, 1)
    bsdf = material.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = material.diffuse_color
    bsdf.inputs['Roughness'].default_value = rauheit
    return material


def _leinen(grund: bpy.types.Material) -> bpy.types.Material:
    """Setzung für ungebleichtes Leinen, 2 Fäden/mm, nur Farbe und Garnrelief."""
    zufall = Random(1656)
    breite = 512
    # Der Garnfarbton ändert sich entlang des Fadens. Stützstellen alle
    # 4 mm (Setzung), am Rand des Rapports wieder in den Anfang übergehen.
    kette, schuss = ([[zufall.uniform(.88, 1.12) for _ in range(16)]
                      for _ in range(128)] for _ in range(2))
    pixel = array('f')
    for y in range(breite):
        for x in range(breite):
            quer = (x // 4 + y // 4) % 2
            faden = schuss[y // 4] if quer else kette[x // 4]
            i, rest = divmod(x if quer else y, 32)
            garn = faden[i] + (faden[(i+1) % 16] - faden[i]) * (rest/32)
            flanke = (.93, 1.04, 1.05, .96)[(y if quer else x) % 4]
            ton = garn * flanke * zufall.uniform(.97, 1.03)
            pixel.extend((.74 * ton, .69 * ton, .62 * ton, 1.))
    bild = bpy.data.images.new('Leinwandbindung', breite, breite, alpha=False)
    bild.pixels.foreach_set(pixel)
    bild.update()
    bild.pack()

    leinen = grund.copy()
    leinen.name = 'Leinen'
    baum = leinen.node_tree
    bsdf = baum.nodes.get('Principled BSDF')
    bsdf.inputs['Sheen Weight'].default_value = .12
    uv = baum.nodes.new('ShaderNodeTexCoord')
    rapport = baum.nodes.new('ShaderNodeMapping')
    # Die UVs des Zuschnitts sind Meter. Die Farbkarte deckt 64 × 64 mm ab.
    rapport.inputs['Scale'].default_value = (1 / .064, 1 / .064, 1)
    stoff = baum.nodes.new('ShaderNodeTexImage')
    stoff.image = bild
    relief = baum.nodes.new('ShaderNodeBump')
    relief.inputs['Distance'].default_value = .00012
    baum.links.new(uv.outputs['UV'], rapport.inputs['Vector'])
    baum.links.new(rapport.outputs['Vector'], stoff.inputs['Vector'])
    baum.links.new(stoff.outputs['Color'], bsdf.inputs['Base Color'])
    baum.links.new(stoff.outputs['Color'], relief.inputs['Height'])
    baum.links.new(relief.outputs['Normal'], bsdf.inputs['Normal'])
    return leinen


def _beziehen(teile: list[bpy.types.Object], log: Callable[[str], None]) -> None:
    grund = _material('Leinengarn', (.51, .435, .34), .86)
    try:
        leinen = _leinen(grund)
    except Exception as fehler:
        log(f'Gewebe ausgefallen, verwende Grundfarbe ({fehler!r})')
        leinen = grund
    farben = [leinen, _material('Knopf', (.29, .20, .12), .43),
              _material('Zwirn', (.37, .295, .21), .78), _material('Knopfloch', (.047, .029, .016), .93)]
    for teil in teile:
        netz = teil.data
        auswahl = [teil['stoffindex']] if 'stoffindex' in teil else range(4)
        for platz, index in enumerate(auswahl):
            stoff = grund if index == 0 and not netz.uv_layers.active else farben[index]
            if platz < len(netz.materials):
                netz.materials[platz] = stoff
            else:
                netz.materials.append(stoff)


def _kamera(punkte: list[Vector], knopf: Vector | None, winkel: float, nah: bool
            ) -> tuple[Vector, Vector, float]:
    """Orthografische Höhe anhand der projizierten Kleidung im Format 4 zu 5."""
    richtung = Vector((sin(winkel), -cos(winkel), .085)).normalized()
    drehung = (-richtung).to_track_quat('-Z', 'Y')
    lokal = drehung.inverted()
    klein = lokal @ punkte[0]
    gross = klein.copy()
    for punkt in punkte:
        p = lokal @ punkt
        klein.x, klein.y, klein.z = min(klein.x, p.x), min(klein.y, p.y), min(klein.z, p.z)
        gross.x, gross.y, gross.z = max(gross.x, p.x), max(gross.y, p.y), max(gross.z, p.z)
    ziel = drehung @ ((klein + gross) * .5)
    hoehe = 1.10 * max((gross.x - klein.x) * 1.25, gross.y - klein.y, .1)
    if nah:
        if knopf is None:
            aussen = max(p.x for p in punkte)
            rand = [p for p in punkte if p.x >= aussen - .11]
            unten = min(p.z for p in rand)
            bund = [p for p in rand if p.z < unten + .055]
            knopf = sum(bund, Vector((0, 0, 0))) / len(bund)
        schulter = Vector((.205, ziel.y, max(p.z for p in punkte) - .08))
        ziel = knopf + (schulter - knopf).normalized() * .115
        hoehe = .43
    return ziel, richtung, hoehe


def _bueste(koerper: bpy.types.Object, grau: bpy.types.Material) -> list[Vector]:
    """Die ausgewertete Haltung als matte Schneiderbüste mit beiden Händen."""
    haut = koerper.evaluated_get(bpy.context.evaluated_depsgraph_get())
    ort = [haut.matrix_world @ v.co for v in haut.data.vertices]
    # 0,96 m als Setzung für den Abschluss innerhalb des Hemds. Nur die
    # vom Fuß erreichbare Fläche entfernen, damit die Finger ganz bleiben.
    nachbarn = [[] for _ in ort]
    for kante in haut.data.edges:
        a, b = kante.vertices
        if ort[a].z < .96 and ort[b].z < .96:
            nachbarn[a].append(b)
            nachbarn[b].append(a)
    stapel = [min(range(len(ort)), key=lambda i: ort[i].z)]
    unten = set(stapel)
    while stapel:
        for i in nachbarn[stapel.pop()]:
            if i not in unten:
                unten.add(i)
                stapel.append(i)
    sichtbar = (i for i in range(len(ort)) if i not in unten)
    index = {i: j for j, i in enumerate(sichtbar)}
    punkte = [ort[i] for i in index]
    flaechen = [tuple(index[i] for i in f.vertices) for f in haut.data.polygons
                if unten.isdisjoint(f.vertices)]
    netz = bpy.data.meshes.new('Büste')
    netz.from_pydata(punkte, [], flaechen)
    netz.update()
    netz.polygons.foreach_set('use_smooth', [True] * len(flaechen))
    netz.materials.append(grau)
    bueste = bpy.data.objects.new('Büste', netz)
    bpy.context.scene.collection.objects.link(bueste)
    return punkte


def _bilder(ordner: Path, teile: list[bpy.types.Object], koerper: bpy.types.Object | None,
            log: Callable[[str], None], frist: float, nahmitte: Vector,
            unterlage: list[bpy.types.Object] | None = None, *, hose: bool = False,
            schaefte: list[bpy.types.Object] | None = None) -> None:
    szene = bpy.context.scene
    szene.render.engine = 'CYCLES'
    szene.render.resolution_x, szene.render.resolution_y = 800, 1000
    szene.render.resolution_percentage = 100
    szene.render.image_settings.file_format = 'PNG'
    szene.render.film_transparent = False
    szene.view_settings.view_transform = 'AgX'
    szene.world = bpy.data.worlds.new('Studio')
    szene.world.use_nodes = True
    szene.world.node_tree.nodes['Background'].inputs[0].default_value = (.205, .2, .2, 1)
    szene.cycles.device = 'CPU'
    szene.cycles.use_denoising = True
    szene.cycles.denoiser = 'OPENIMAGEDENOISE'
    szene.cycles.denoising_use_gpu = False
    szene.cycles.use_adaptive_sampling = True
    szene.cycles.adaptive_threshold = .05
    szene.cycles.max_bounces = 2
    szene.cycles.diffuse_bounces = 1
    szene.cycles.glossy_bounces = 1
    szene.cycles.samples = 24
    kamera = bpy.data.objects.new('Blick', bpy.data.cameras.new('Blick'))
    szene.collection.objects.link(kamera)
    szene.camera = kamera
    kamera.data.type = 'ORTHO'
    kamera.data.sensor_fit = 'VERTICAL'

    # Studio-Setzungen in Watt und Metern, relativ zur Blickrichtung.
    lampen = []
    for name, leistung, groesse, position in (
        ('Fenster', 56, 1.65, (-1.35, -1.55, 1.25)),
        ('Aufhellung', 18, 1.85, (1.45, -1.25, .48)),
        ('Streiflicht', 33, 1.15, (.94, 1.28, 1.13)),
    ):
        lampe = bpy.data.objects.new(name, bpy.data.lights.new(name, 'AREA'))
        szene.collection.objects.link(lampe)
        lampe.data.energy, lampe.data.size = leistung, groesse
        lampen.append((lampe, Vector(position)))

    grau = _material('Formprobe', (.40, .40, .40), .86)
    punkte = []
    knopf = None
    for teil in teile + (unterlage or []):
        welt = teil.matrix_world
        ort = [welt @ v.co for v in teil.data.vertices]
        punkte.extend(ort)
        if teil.get('manschette') and ort:
            knopf = sum(ort, Vector((0, 0, 0))) / len(ort)
    ansichten = [('vorn', 0), ('grau', 0), ('schraeg', 38), ('hinten', 180)]
    if hose:
        ansichten.append(('knie', -15))
    else:
        if unterlage is None:
            ansichten.append(('aermel', 51))
        ansichten.append(('kragen', 30))
    if koerper is not None:
        ansichten.append(('getragen', 38))
    else:
        log('getragen.png entfällt ohne Körper')
    wahl = os.environ.get('SCHNEIDER_ANSICHTEN')  # etwa vorn,schraeg für kurze Läufe
    ansichten = [a for a in ansichten if wahl is None or a[0] in wahl.split(',')]
    for i, (name, grad) in enumerate(ansichten):
        beginn = monotonic()
        try:
            # Erst nach dem Export und allen reinen Kleideransichten.
            if name == 'getragen' and koerper is not None:
                if hose:
                    # Den Stand samt Füßen bis knapp über den Bund zeigen.
                    bund = max(p.z for p in punkte)
                    for teil in [koerper, *(schaefte or [])]:
                        teil.hide_render = False
                        if not teil.data.materials:
                            teil.data.materials.append(grau)
                    haut = koerper.evaluated_get(bpy.context.evaluated_depsgraph_get())
                    stand = (haut.matrix_world @ v.co for v in haut.data.vertices)
                    punkte.extend(p for p in stand if p.z <= bund + .04)
                else:
                    _bueste(koerper, grau)
            if name == 'knie':
                # Setzung für beide Ränder des großen Flickens mit umgebender Wolle.
                ziel = nahmitte
                richtung = Vector((sin(radians(grad)), -cos(radians(grad)), .085)).normalized()
                hoehe = .30
            elif name == 'kragen' or (name == 'getragen' and not hose):
                # Setzungen in m. Steg, Spitzen und Ansatz auch am Körper groß zeigen.
                ziel = nahmitte - Vector((0, 0, .030))
                richtung = Vector((sin(radians(grad)), -cos(radians(grad)), .10)).normalized()
                hoehe = .32
                if unterlage is not None:
                    ziel.z -= .058
                    hoehe = .43
            else:
                ziel, richtung, hoehe = _kamera(punkte, knopf, radians(grad), name == 'aermel')
            kamera.location = ziel + richtung * 3
            kamera.rotation_euler = (-richtung).to_track_quat('-Z', 'Y').to_euler()
            kamera.data.ortho_scale = hoehe
            drehung = Matrix.Rotation(radians(grad), 3, 'Z')
            for lampe, ort in lampen:
                versatz = drehung @ ort
                lampe.location = ziel + versatz
                lampe.rotation_euler = (-versatz).to_track_quat('-Z', 'Y').to_euler()
            bpy.context.view_layer.material_override = grau if name == 'grau' else None
            # Das Cycles-Zeitlimit gilt nur für die Integrationszeit je Bild.
            szene.cycles.time_limit = max(.5, (frist - monotonic()) / (len(ansichten) - i) - 3)
            szene.render.filepath = str(ordner / (name + '.png'))
            try:
                status = bpy.ops.render.render(write_still=True)
            except RuntimeError as fehler:
                log(f'{name} zweiter Versuch ohne Entrauschung ({fehler!r})')
                szene.cycles.use_denoising = False
                szene.cycles.time_limit = .5
                try:
                    status = bpy.ops.render.render(write_still=True)
                finally:
                    szene.cycles.use_denoising = True
            if 'FINISHED' not in status:
                raise RuntimeError('Abbruch durch Cycles')
            log(f'{name}.png in {monotonic() - beginn:.2f} s, Bildhöhe {hoehe:.3f} m')
        except Exception as fehler:
            log(f'{name}.png fehlgeschlagen ({fehler!r})')
    bpy.context.view_layer.material_override = None


def ausgabe(ordner: Path, teile: list[bpy.types.Object], koerper: bpy.types.Object | None,
            log: Callable[[str], None], frist: float, kragenmitte: Vector,
            unterlage: list[bpy.types.Object] | None = None, *, hose: bool = False,
            schaefte: list[bpy.types.Object] | None = None) -> None:
    """Nur die statischen Teile. Bei der Hose ist die Nahbildmitte das rechte Knie.

    Fehler im Export dürfen die Bilder nicht verhindern.
    """
    szene = bpy.context.scene
    if koerper is not None:
        koerper.hide_render = True
    for objekt in szene.objects:
        objekt.hide_render = objekt not in teile
    bpy.context.view_layer.update()
    try:
        if unterlage is None and not hose:
            _beziehen(teile, log)
    except Exception as fehler:
        log(f'Materialfehler ({fehler!r})')
    datei = 'hose-hoch.glb' if hose else ('hemd-hoch.glb' if unterlage is None else 'weste-hoch.glb')
    beginn = monotonic()
    try:
        bpy.ops.object.select_all(action='DESELECT')
        for teil in teile:
            teil.select_set(True)
        bpy.context.view_layer.objects.active = teile[0]
        status = bpy.ops.export_scene.gltf(
            filepath=str(ordner / datei), export_format='GLB', use_selection=True,
            export_apply=True, export_animations=False, export_yup=True, export_texcoords=True,
            export_normals=True)
        if 'FINISHED' not in status:
            raise RuntimeError('Abbruch durch glTF-Export')
        log(f'{datei} in {monotonic() - beginn:.2f} s')
    except Exception as fehler:
        log(f'GLB-Export fehlgeschlagen ({fehler!r})')
    for teil in unterlage or []:
        teil.hide_render = False
    _bilder(ordner, teile, koerper, log, frist, kragenmitte, unterlage, hose=hose, schaefte=schaefte)
