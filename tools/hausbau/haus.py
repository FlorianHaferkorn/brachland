"""D1720/D1721 · blender --background --factory-startup --python tools/hausbau/haus.py -- <ordner> [blatt.json] [--zwei-meter | --spiel <ordner>]"""
from __future__ import annotations

import json
import math
import random
import sys
import time
import traceback
from pathlib import Path

HIER = Path(__file__).resolve().parent
sys.path.insert(0,str(HIER))
from bau import baue
from netz import Netz
from pruefung import pruefe, statistik

BLATT = HIER.parents[1] / 'content/hausblaetter/foersterhaus.json'


def plan(blatt: dict, log=print):
    info = {}
    haus = baue(blatt,0)
    for i,name in enumerate(('nah','mittel','fern')):
        stufe = haus if not i else baue(blatt,i)
        info[name] = statistik(stufe)
        log(f"{name}: {info[name]['dreiecke']} Dreiecke, {info[name]['eindeutig']} eindeutige Netze")
    pruefe(haus,log)
    return haus,info


def muster(haus):
    """Alle Fassungen derselben Vorlage, unabhängig von der Auswahl am Musterhaus."""
    for art,(funktion,masse) in haus.muster.items():
        reihe = []
        for fassung in ('heil','geflickt','kaputt'):
            n = Netz(haus.b,0,fassung,f"{haus.b['saat']}/{(art,fassung,repr(masse))}")
            funktion(n,*masse)
            reihe.append(n)
        yield art,reihe


def cycles(bpy, szene, blatt, log):
    if bpy.app.version[0] not in (4,5):
        raise RuntimeError(f'Blender 4 oder 5 erwartet, gefunden: {bpy.app.version_string}')
    szene.render.engine = 'CYCLES'
    c = szene.cycles
    c.samples = min(64,max(1,int(blatt['samples'])))
    c.use_denoising = True
    c.denoiser = 'OPENIMAGEDENOISE'
    c.max_bounces = 5
    c.transmission_bounces = 4
    c.diffuse_bounces = 2
    c.use_adaptive_sampling = True
    c.adaptive_threshold = .035
    c.seed = blatt['saat']
    c.device = 'CPU'
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'
        if hasattr(prefs,'refresh_devices'):
            prefs.refresh_devices()
        else:
            prefs.get_devices()
        if any(d.type == 'METAL' for d in prefs.devices):
            for d in prefs.devices:
                d.use = d.type == 'METAL'
            c.device = 'GPU'
    except (AttributeError,KeyError,TypeError,RuntimeError) as e:
        log(f'Metal nicht verfügbar, Cycles auf der CPU: {e}')
    # Die Namen verfügbarer AgX-Looks hängen von Blenders Farbkonfiguration ab.
    if szene.view_settings.view_transform == 'AgX':
        try:
            szene.view_settings.look = 'AgX - Medium High Contrast'
        except (TypeError,ValueError):
            log('AgX-Kontrast nicht verfügbar, Standardkontrast bleibt erhalten')
    r = szene.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = 1280,853,100
    r.image_settings.file_format = 'PNG'
    r.image_settings.color_mode = 'RGB'
    r.film_transparent = False
    r.use_persistent_data = False
    log(f'Blender {bpy.app.version_string}, Cycles {c.device}, höchstens {c.samples} Samples, OIDN')


def beleuchte(bpy, szene, licht, log):
    from mathutils import Vector
    welt = bpy.data.worlds.new('Wolkendecke')
    szene.world = welt
    if welt.node_tree is None:
        welt.use_nodes = True
    nt = welt.node_tree
    nt.nodes.clear()
    def neu(name):
        return nt.nodes.new('ShaderNode'+name)
    ort = neu('TexCoord')
    wolken = neu('TexNoise')
    wolken.inputs['Scale'].default_value = 8
    wolken.inputs['Detail'].default_value = 5
    nt.links.new(ort.outputs['Generated'],wolken.inputs['Vector'])
    farben = neu('ValToRGB')
    grau, hell = farben.color_ramp.elements
    grau.position, grau.color = .24,(.43,.55,.72,1)
    hell.position, hell.color = .69,(1.45,1.51,1.62,1)
    nt.links.new(wolken.outputs['Fac'],farben.inputs['Fac'])
    hintergrund = neu('Background')
    # Ferner Waldrand als Teil des Umgebungslichts. Er spiegelt sich je
    # nach Blickrichtung in den Scheiben, ohne zusätzliche Geometrie.
    def rechne(art,a,b):
        k = neu('Math')
        k.operation = art
        for i,v in enumerate((a,b)):
            if isinstance(v,(float,int)):
                k.inputs[i].default_value = v
            else:
                nt.links.new(v,k.inputs[i])
        return k.outputs[0]
    richtung = neu('SeparateXYZ')
    nt.links.new(ort.outputs['Generated'],richtung.inputs[0])
    x,y,z = richtung.outputs
    winkel = rechne('ARCTAN2',x,y)
    hoehe = rechne('ABSOLUTE',z,0)
    # D367 hat acht Ansichten pro Atlas. Ganze Umläufe und versetzte
    # Waldränder verhindern eine senkrechte Naht im Umgebungslicht.
    farbe = farben.outputs['Color']
    for baum,umlauf,phase,skala,versatz in ((1,4,.28,2.38,.33),
                                            (0,3,.12,1.92,.17),
                                            (2,2,.06,1.52,.04)):
        uv = neu('CombineXYZ')
        nt.links.new(rechne('ADD',rechne('MULTIPLY',winkel,umlauf/math.tau),phase),uv.inputs[0])
        v = rechne('ADD',rechne('MULTIPLY',hoehe,skala),versatz)
        nt.links.new(rechne('MINIMUM',v,.999),uv.inputs[1])
        wald = neu('TexImage')
        pfad = HIER.parents[1] / f'public/material/baum-buche-{baum}-fern-farbe.webp'
        wald.image = bpy.data.images.load(str(pfad),check_existing=True)
        if tuple(wald.image.size) != (2048,512) or wald.image.channels != 4:
            raise RuntimeError(f'Waldrand braucht D367-Atlas mit Alpha: {pfad}')
        log(f'Umgebungslicht mit lokaler Kronenmaske {pfad.name}')
        nt.links.new(uv.outputs[0],wald.inputs['Vector'])
        saum = neu('Mix')
        saum.data_type = 'RGBA'
        nt.links.new(wald.outputs['Alpha'],saum.inputs[0])
        nt.links.new(farbe,saum.inputs[6])
        nt.links.new(wald.outputs['Color'],saum.inputs[7])
        farbe = saum.outputs[2]
    nt.links.new(farbe,hintergrund.inputs['Color'])
    hintergrund.inputs['Strength'].default_value = licht['himmel']
    nt.links.new(hintergrund.outputs[0],neu('OutputWorld').inputs['Surface'])
    sonne = bpy.data.lights.new('Sonne','SUN')
    sonne.energy, sonne.angle = licht['sonne'], math.radians(licht['winkel'])
    sonne.color = (1,.91,.79)
    o = bpy.data.objects.new('Sonne',sonne)
    szene.collection.objects.link(o)
    o.rotation_euler = (-Vector(licht['richtung'])).to_track_quat('-Z','Y').to_euler()


def netzdaten(bpy, name, n, stoffe):
    """Geteilte Punkte, eigene Schleifen-UV je Brettseite. Keine Modifikatoren im Budget."""
    mesh = bpy.data.meshes.new(name)
    punkte, flaechen, uv, ids, slots = {}, [], [], [], {}
    brett,anstrich = [],[]
    for stoff,ring,koordinaten in n.flaechen:
        if stoff not in slots:
            slots[stoff] = len(slots)
            mesh.materials.append(stoffe[stoff])
        ids.append(slots[stoff])
        flaechen.append([punkte.setdefault(tuple(p),len(punkte)) for p in ring])
        uv.extend(k for paar in koordinaten for k in paar)
        # Breite auf einen Streifen der Brettaufnahme normieren, Länge in m.
        # Der ganzzahlige Anteil wählt je Fläche einen anderen Zuschnitt.
        us = [u for u,v in koordinaten]
        start,breite = min(us),max(us)-min(us)
        nummer = len(ids)%97
        for u,v in koordinaten:
            brett.extend((nummer+.001+.998*(u-start)/max(breite,1e-8),v))
        # Meter im Brettverband, auch am abgesackten Flügel. Der Lack
        # bleibt beim Drehen am Brett und genau um den Nagelkopf herum.
        for p in ring:
            x,_,z = n.brettlage.lokal(p)
            anstrich.extend((x,z))
    mesh.from_pydata(list(punkte),[],flaechen)
    mesh.polygons.foreach_set('material_index',ids)
    for bezeichnung,daten in [('UVMap',uv),('Brett',brett),('Anstrich',anstrich)]:
        karte = mesh.uv_layers.new(name=bezeichnung)
        if hasattr(karte,'uv'):
            karte.uv.foreach_set('vector',daten)
        else:
            karte.data.foreach_set('uv',daten)
    mesh.uv_layers.active_index = 0
    mesh.uv_layers[0].active_render = True
    mesh.update()
    mesh.calc_loop_triangles()
    if len(mesh.loop_triangles) != n.dreiecke:
        raise RuntimeError(f'{name}: Blender trianguliert anders als der Zuschnitt')
    return mesh


def tafel(bpy, haus, objekt):
    """Vergleichsblatt. Pro Gruppe gleicher Maßstab, von links heil, geflickt, kaputt."""
    from mathutils import Vector, Matrix
    neigung = Matrix.Rotation(math.radians(24),4,'X')
    drehung = Matrix.Rotation(math.radians(-18),4,'Z')
    for nr,(name,reihe) in enumerate(muster(haus)):
        rotation = neigung @ drehung
        if name in ('Falzziegel','Wellblechflicken'):
            rotation = Matrix.Rotation(math.radians(54),4,'X') @ drehung
        # Lange Teile fast stirnseitig zeigen, damit Querschnitt und
        # Reparatur bei unveränderten Proportionen erkennbar bleiben.
        if name in ('Blockbalken','Pfette','Sparren','Ortgang','Rinne'):
            winkel = 84 if name == 'Rinne' else 87
            rotation = Matrix.Rotation(math.radians(5),4,'X') @ Matrix.Rotation(math.radians(winkel),4,'Z')
        if name == 'Kamin':
            rotation = Matrix.Rotation(math.radians(72),4,'X') @ drehung
        punkte = [rotation @ Vector(p) for n in reihe for _,ring,_ in n.flaechen for p in ring]
        ecken = [(min(a),max(a)) for a in zip(*punkte)]
        mitte = Vector([(a+b)/2 for a,b in ecken])
        faktor = min(.88/(ecken[0][1]-ecken[0][0]),1.51/(ecken[2][1]-ecken[2][0]))
        x, z = (nr%4-1.5)*3.1,(1.5-nr//4)*2+.14
        for j,n in enumerate(reihe):
            o = objekt(name,n)
            o.matrix_world = (Matrix.Translation(Vector((x+j-1,0,z))-mitte*faktor)
                              @ rotation @ Matrix.Scale(faktor,4))
        schrift = bpy.data.curves.new(name,'FONT')
        schrift.body = name.replace('Haustuer','Haustür')
        schrift.align_x = 'CENTER'
        schrift.size = .184
        schild = bpy.data.objects.new(name,schrift)
        bpy.context.scene.collection.objects.link(schild)
        schild.location = (x,0,z-.98)
        schild.rotation_euler.x = math.pi/2
    # Dunkler neutraler Hintergrund für die weißen Beschriftungen.
    welt = bpy.context.scene.world.node_tree
    hintergrund = next(k for k in welt.nodes if k.type == 'BACKGROUND')
    strahl = welt.nodes.new('ShaderNodeLightPath')
    mix = welt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    welt.links.new(strahl.outputs['Is Camera Ray'],mix.inputs[0])
    welt.links.new(hintergrund.inputs['Color'].links[0].from_socket,mix.inputs[6])
    mix.inputs[7].default_value = (.046,.052,.059,1)
    welt.links.new(mix.outputs[2],hintergrund.inputs['Color'])


def saumstellen(haus, anzahl, zufall, radius):
    """Wie im Spiel den Eingang und den Platz der festen Anbauten aussparen."""
    from spiel import hindernisse
    b = haus.b
    saum = b['spiel']['saum']
    rand = max(radius,saum['abstandM'])
    gesperrt = hindernisse(haus)
    stellen = []
    for _ in range(anzahl*32):
        x = zufall.random()*b['laenge']
        y = b['breite']/2+saum['abstandM']+saum['breiteM']*zufall.random()
        if y-b['breite']/2 < rand or abs(x-b['tuer']['x']) < b['tuer']['breite']:
            continue
        if any(t['x0']-rand < x < t['x1']+rand and y < t['z1']+rand for t in gesperrt):
            continue
        if any(math.dist((x,-y),p) < radius for p in stellen):
            continue
        stellen.append((x,-y))
        if len(stellen) == anzahl:
            break
    return stellen


def wiesensaum(bpy, haus, objekt, material, log):
    """Nur Cycles-Umgebung. Die Spielpflanzen bleiben außerhalb des Hausnetzes."""
    import stoffe
    b = haus.b
    if 'spiel' not in b:
        return []
    saum = b['spiel']['saum']
    zufall = random.Random(f"{b['saat']}/Wiesensaum")
    wiese = []
    # D272, UV ab der Wurzel, zwei gekreuzte Karten in den Atlasmaßen (m).
    daten = json.loads((stoffe.ORDNER/'gras-horste.json').read_text(encoding='utf8'))
    atlas = [k for k in daten['kacheln'] if k['art'] == 'gruen']
    material['gras'] = stoffe.blattkarte('Grashorste','gras-horste')
    gras = Netz(b,0,'heil','Gras')
    for x,y in saumstellen(haus,saum['gras'],zufall,.10):
        k = zufall.choice(atlas)
        u,v,w,h = k['rect']
        l = k['groesse']
        winkel = zufall.random()*math.tau
        for a in (winkel,winkel+math.pi/2):
            dx,dy = math.cos(a)*l/2,math.sin(a)*l/2
            gras.flaeche('gras',[(x-dx,y-dy,-.01),(x+dx,y+dy,-.01),
                       (x+dx,y+dy,l-.01),(x-dx,y-dy,l-.01)],[(u,v),(u+w,v),(u+w,v+h),(u,v+h)])
    if gras.flaechen:
        wiese.append(objekt('Grassoden',gras))
    # D229, die 2 cm Wurzeleinstand stecken bereits im Scan.
    # Halbe Diagonale aus den GLB-Grenzen von farn_scan_a, bei höchstens
    # 89 % Größe. Damit schneiden die Wedel bei keiner Drehung ins Haus.
    stellen = saumstellen(haus,saum['farn'],zufall,math.hypot(.442,.491)*.89)
    if stellen:
        datei = stoffe.ORDNER.parent/'props/farn_scan_a.glb'
        if not datei.is_file():
            log('Farnscan fehlt, Cycles-Wiese nur mit Gras')
            return wiese
        bpy.ops.import_scene.gltf(filepath=str(datei))
        farn = next(o for o in bpy.context.selected_objects if o.type == 'MESH')
        farn.data.materials.clear()
        farn.data.materials.append(stoffe.blattkarte('Farn','hof-farn-farbe'))
        for i,(x,y) in enumerate(stellen):
            o = farn if not i else farn.copy()
            if i:
                bpy.context.scene.collection.objects.link(o)
            o.location = (x,y,0)
            o.rotation_euler.z = zufall.random()*math.tau
            o.scale = (zufall.uniform(.65,.89),)*3
            wiese.append(o)
    log(f"Cycles-Wiese mit {len(stellen)} Farnen und {len(gras.flaechen)//2} Grashorsten")
    return wiese


def bilder(haus, ordner, log):
    import bpy
    from mathutils import Vector, Matrix
    import stoffe
    szene = bpy.context.scene
    for o in szene.objects:
        o.hide_render = True
    b = haus.b
    cycles(bpy,szene,b,log)
    beleuchte(bpy,szene,b['licht'],log)
    material = stoffe.erzeuge(b,log)
    benoetigt = {s for n in haus.vorrat.values() for s,_,_ in n.flaechen}
    if benoetigt-material.keys():
        raise ValueError(f'Fehlende Baustoffe: {sorted(benoetigt-material.keys())}')
    netze = {}
    def objekt(name,n):
        if n not in netze:
            netze[n] = netzdaten(bpy,name,n,material)
        o = bpy.data.objects.new(name,netze[n])
        szene.collection.objects.link(o)
        return o

    wiese = Netz(b,0,'heil','Wiese')
    r = 5*b['laenge']
    wiese.flaeche('wiese',[(-r,-r,0),(r,-r,0),(r,r,0),(-r,r,0)])
    modell = [objekt('Wiese',wiese)]
    modell.extend(wiesensaum(bpy,haus,objekt,material,log))
    for teil in haus.teile:
        o = objekt(teil.art,teil.netz)
        o.matrix_world = Matrix.Translation(teil.lage.ort) @ Matrix(teil.lage.achsen).transposed().to_4x4()
        modell.append(o)
    kamera = bpy.data.cameras.new('Kamera')
    kamera.sensor_width = 36
    auge = bpy.data.objects.new('Kamera',kamera)
    szene.collection.objects.link(auge)
    szene.camera = auge

    for name in ('ganz','nah','giebel','teile'):
        if name == 'teile':
            for o in modell:
                o.hide_render = True
            tafel(bpy,haus,objekt)
            kamera.type = 'ORTHO'
            kamera.ortho_scale = 12.6
            ort,ziel = (0,-20,0),(0,0,0)
        else:
            ort,ziel,kamera.lens = b['kameras'][name]
            if name == 'nah':
                log(f"Nahkamera {abs(ort[1]+b['breite']/2):.3f} m vor der Südwand")
        auge.location = ort
        auge.rotation_euler = (Vector(ziel)-Vector(ort)).to_track_quat('-Z','Y').to_euler()
        pfad = ordner / (name+'.png')
        szene.render.filepath = str(pfad)
        log(f'Beginne {pfad.name}')
        status = bpy.ops.render.render(write_still=True)
        if 'FINISHED' not in status or not pfad.is_file():
            raise RuntimeError(f'Cycles hat {pfad.name} nicht geschrieben: {status}')
        log(f'{pfad.name} geschrieben')


def kamerawahl(blatt: dict, detail: bool) -> None:
    if detail:
        ort,ziel,brennweite = blatt['kameras']['detail']
        if not math.isclose(-ort[1]-blatt['breite']/2,2,abs_tol=1e-6):
            raise ValueError('Detailkamera muss 2 m vor der Südwand stehen')
        blatt['kameras']['nah'] = [ort,ziel,brennweite]


def start():
    args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    ziel = None
    if '--spiel' in args:
        i = args.index('--spiel')
        if i != len(args)-2 or '--zwei-meter' in args:
            raise SystemExit(__doc__)
        ziel = Path(args[i+1]).resolve()
        args = args[:i]
    detail = bool(args and args[-1] == '--zwei-meter')
    if detail:
        args = args[:-1]
    if len(args) not in (1,2):
        raise SystemExit(__doc__)
    ordner = Path(args[0]).resolve()
    ordner.mkdir(parents=True,exist_ok=True)
    beginn = time.monotonic()
    with (ordner/'log.txt').open('w',encoding='utf8') as datei:
        def log(text):
            print(text,flush=True)
            print(text,file=datei,flush=True)
        try:
            pfad = Path(args[1]) if len(args)>1 else BLATT
            log(f'D1720 · {pfad.name}')
            blatt = json.loads(pfad.read_text(encoding='utf8'))
            if ziel is not None:
                blatt['spiel']['runde'] = 2
            kamerawahl(blatt,detail)
            haus,info = plan(blatt,log)
            info['nahkamera'] = blatt['kameras']['nah']
            if ziel is None:
                bilder(haus,ordner,log)
            else:
                from spiel import schreibe
                info['spiel'] = schreibe(haus,ziel,log)
            info['laufzeit_s'] = round(time.monotonic()-beginn,3)
            info['saat'] = haus.b['saat']
            # macOS meldet ru_maxrss in Bytes, inkl. Blender vor Skriptbeginn.
            if sys.platform == 'darwin':
                import resource
                info['prozess_spitze_byte'] = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
                log(f"Prozessspitze (RSS, ohne gesonderte GPU-Bilanz) {info['prozess_spitze_byte']} Byte")
                if info['prozess_spitze_byte'] >= 3_000_000_000:
                    log('WARNUNG: Prozessspitze erreicht mindestens 3 GB')
            if info['laufzeit_s'] >= 8*60:
                log('WARNUNG: Laufzeit erreicht mindestens acht Minuten')
            (ordner/'info.json').write_text(json.dumps(info,indent=2,ensure_ascii=False)+'\n',encoding='utf8')
            log(f"Gesamtlauf ab Skriptstart {info['laufzeit_s']} s")
        except Exception as e:
            log(traceback.format_exc())
            raise SystemExit(f'Försterhaus abgebrochen: {e}') from e


if __name__ == '__main__':
    start()
