"""
BRACHLAND — Szenenexport (Stufe 2, ADR-0006): die Blender-Szene als GLB fuer die Engine.

    blender --background .cache/blender/oental_probe.blend --python tools/szenenexport.py -- public/bauten felsmulde [groesse]

Was passiert:
- **Bauten** (Mauern, Kern, Hof, Becken, Bloecke, Geroell, Wurzeln, Staemme): Smart-UV je Objekt,
  dann werden die prozeduralen Cycles-Materialien in Bilder **gebacken** (Grundfarbe, Rauheit,
  Normale im Tangentenraum) und als Principled-Material mit drei Texturen exportiert.
- **Gruen** (Kronen, Nadeln, Farn, Efeu): Grundfarbe in **Vertexfarben** gebacken (kein UV noetig);
  die Loecher im Laub rechnet die Engine mit demselben Rauschen im Shader nach.
- Wasserflaechen kommen als eigenes Objekt ohne Backen (Engine-Wasser).
Achsen: glTF ist Y-oben; der Exporter dreht Blender-Z nach Y und Blender-Y nach −Z — genau die
Abbildung von `tools/terrainexport.ts` (X = x, Y = −z, Z = y). Ursprung der Szene = Weltpunkt (cx, cz)
aus `.cache/blender/terrain.json`, Hoehe h0.
"""
import bpy, math, sys, os, json, time, re

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ZIEL = ARGS[0] if ARGS else 'public/bauten'
NAME = ARGS[1] if len(ARGS) > 1 else 'felsmulde'
AKTE = json.load(open(os.environ['SZENE_AKTE'], encoding='utf8')) if os.environ.get('SZENE_AKTE') else {}
if AKTE and AKTE['id'] != NAME:
    raise ValueError(f'Ortsakte passt nicht zu {NAME}')
# Einzelaufrufe und ältere Ortsakten ohne Exportblock verwenden die
# bisherigen Vorgaben. Die Felsmuldenakte ist dafür die einzige Quelle.
EXPORT = AKTE.get('export') or json.load(open(os.path.join(
    os.path.dirname(__file__), 'ort', 'felsmulde.json'), encoding='utf8'))['export']
EINZELN = EXPORT.get('einzeln', False)
MITTE = EXPORT['mitte']
BACKORDNER = os.path.join(ZIEL, 'backbilder') if EINZELN else '.cache/blender/bake'
GROESSE = int(ARGS[2]) if len(ARGS) > 2 else 512
MARGIN = 24        # Pixel Bleed je UV-Insel (D159); 6 war zu wenig, das Schwarz dazwischen blutete ein
os.makedirs(ZIEL, exist_ok=True)
sc = bpy.context.scene
# D448: Zielbild-Szene (`stilframes.py` Runde 4, gespeichert per `AFRAME_BLEND`) statt Szenenbau — Mauern, Steine, Felsen,
# Moos und Streu aus Scans; Gras, Kraut und die Scan-Bäume bleiben draussen (Rahmenkronen, D446). `SZENE_ZIEL=1`.
ZIELSZENE = os.environ.get('SZENE_ZIEL') == '1'
ZIEL_BAU = tuple(EXPORT['bau'])

def grundname(name):
    """Blender nummeriert gleichnamige Werkstücke ab .001."""
    return re.sub(r'\.\d{3,}$', '', name)

if ZIELSZENE and not EINZELN:   # Schweres vor dem Backen löschen: die Bake-Strahlen sehen sonst Millionen Halme und vier Scan-Bäume (Grafikspeicher)
    weg = [o for o in sc.objects if o.type == 'MESH' and re.match(r'^(Baum|Wald|Gras|Kantengras|GrasW|Kantenkraut|Kraut|Nessel|Sauerklee|Ampfer|FarnW|FarnZ|Loewenzahn|Immergruen|Krongras|Kronkraut|Kronfarn|Karte_|fern_|Ruecken|Halm|Jungfichte|Strauch|Blattpflanze|Icosphere|Hofdunst|terrain)', o.name)]
    for o in weg: bpy.data.objects.remove(o, do_unlink=True)
    # Gelöschte Objekte geben ihre Netze erst beim Aufräumen frei (Scan-Bäume, 13 000 Pflanzen) — ohne das lief der
    # Export bei 8 GB Speicher fünfmal in Exit 137
    bpy.data.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)
    print('ZIELSZENE entfernt', len(weg), flush=True)

def ist_bau(o):
    n = o.name
    if EINZELN: return o.type == 'MESH' and not o.hide_render and grundname(n) in ZIEL_BAU
    if ZIELSZENE and o.type == 'MESH' and n.startswith(ZIEL_BAU) and not n.endswith('_Wasser'): return True
    return o.type in ('MESH', 'CURVE') and (n.startswith(('MauerA', 'MauerB', 'MauerC', 'Stuetzmauer', 'Hof', 'Becken', 'Moosblock', 'Geroell', 'Wurzel', 'Steg', 'Wehr', 'Wasserblock', 'Sturzstamm'))
            or (n.startswith(('Held', 'Weide')) and ('_Stamm' in n or '_Ast' in n or '_Anlauf' in n or '_Rute' in n))) and not n.endswith('_Wasser')

def ist_gruen(o):
    n = o.name
    if ZIELSZENE or EINZELN: return False   # D448: Pflanzen des Zielbilds mit ihren Scan-Texturen über `tools/pflanzenexport.py`
    return (o.type == 'MESH' and (n.startswith(('Farn', 'Efeu', 'Schilf')) or (n.startswith(('Held', 'Wald', 'Weide')) and (n.endswith('_Krone') or n.endswith('_Nadeln'))))) \
        or (o.type == 'CURVE' and n.startswith('Wald')) \
        or (o.type == 'MESH' and n.startswith('Wald') and n.endswith('_Stamm'))   # Fichtenstamm ist ein Kegelnetz, kein Kurvenobjekt — fehlte im ersten Export (Nadeln schwebten)

def ist_waldholz(o):
    """Waldstaemme: grob, Vertexfarbe, alle zu **einem** Netz — 180 Staemme backt niemand einzeln."""
    return (o.type == 'CURVE' and o.name.startswith('Wald')) or (o.type == 'MESH' and o.name.startswith('Wald') and o.name.endswith('_Stamm'))

def ist_wasser(o):
    return not EINZELN and o.type == 'MESH' and o.name.endswith('_Wasser')

def zu_mesh(o):
    """Kurven (Staemme, Wurzeln) in Netze wandeln — Backen und Export brauchen Flaechen."""
    if o.type != 'CURVE': return o
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target='MESH')
    return bpy.context.view_layer.objects.active

def cycles_gpu():
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from geraetewahl import waehle_geraet
    waehle_geraet(sc)
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.cycles.use_denoising = False
    # AO-Reichweite fuer den Bake: 0,35 m — **Mikroverdeckung**, nicht die grosse (D159).
    # Mit 8 m sah ein Stein in einer Mauer fast nur Mauer: ao ~ 0 ueber die ganze Flaeche, Faktor 0,35,
    # und die gebackene Farbe war #3a3a32 statt #8a7a68 — im Spiel eine schwarze Wand mit hellem Saum,
    # auch mit `?ao=0` (gemessen). Die **grosse** Verdeckung (Mauer verschattet Hof) macht seit D158 der
    # SSAO-Pass der Engine mit 8 m Radius; sie hier nochmals zu backen war doppelt.
    try: sc.world.light_settings.distance = 0.35
    except Exception as e: print('AO-Distanz', e)
    # Margin 6 -> 24 px mit ADJACENT_FACES: eine Mauer hat ~200 UV-Inseln auf 1024 px, und das Schwarz
    # zwischen ihnen blutete beim Mipmapping in die Steine (sichtbar ab ~30 m Kameraabstand).
    sc.render.bake.margin = MARGIN; sc.render.bake.use_clear = True
    try: sc.render.bake.margin_type = 'ADJACENT_FACES'
    except Exception as e: print('Margin-Art', e)

def uv(o):
    if EINZELN:
        # Gespeicherte Szene: UVMap in Metern, Brett mit Werkstücknummer.
        # Leere Normalen-UV und TexCoord.UV vor dem Wechsel explizit binden.
        lagen = o.data.uv_layers
        quelle = next(l.name for l in lagen if l.active_render)
        for mat in o.data.materials:
            nt = mat.node_tree
            for knoten in list(nt.nodes):
                if knoten.type in ('NORMAL_MAP','UVMAP') and not knoten.uv_map:
                    knoten.uv_map = quelle
                if knoten.type == 'TEX_COORD' and knoten.outputs['UV'].is_linked:
                    original = nt.nodes.new('ShaderNodeUVMap')
                    original.uv_map = quelle
                    for link in list(knoten.outputs['UV'].links):
                        nt.links.new(original.outputs[0], link.to_socket)
        atlas = lagen.new(name='Atlas', do_init=False)
        lagen.active_index = len(lagen)-1
        atlas.active_render = True
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=EXPORT.get('inselrand',{}).get(grundname(o.name),0.012))
    bpy.ops.object.mode_set(mode='OBJECT')

def werkstoff(mat):
    # Auch Glas und Altleinen haben im Original einen Mischknoten am Ausgang.
    return next(n for n in mat.node_tree.nodes if n.type in ('BSDF_PRINCIPLED', 'BSDF_GLASS', 'BSDF_DIFFUSE'))

def kanal(mat, art):
    """Albedo und Rauheit vor dem BSDF abgreifen. DIFFUSE würde bei Metall
    und Glas einen Lichtanteil entfernen. EMIT enthält weder Sonne noch AO."""
    nt = mat.node_tree
    bsdf = werkstoff(mat)
    aus = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output)
    alt = aus.inputs['Surface'].links[0].from_socket
    feld = 'Base Color' if bsdf.type == 'BSDF_PRINCIPLED' else 'Color'
    wert = bsdf.inputs[feld if art == 'DIFFUSE' else 'Roughness']
    em = nt.nodes.new('ShaderNodeEmission')
    if wert.is_linked:
        nt.links.new(wert.links[0].from_socket, em.inputs['Color'])
    elif wert.type == 'RGBA':
        em.inputs['Color'].default_value = wert.default_value
    else:
        em.inputs['Color'].default_value = (*([wert.default_value]*3), 1.)
    nt.links.new(em.outputs[0], aus.inputs['Surface'])
    return em, alt, aus

def backe_bild(o, mat, art, groesse, dateiname):
    img = bpy.data.images.new(dateiname, groesse, groesse, alpha=False)
    if art != 'DIFFUSE': img.colorspace_settings.name = 'Non-Color'
    knoten = []
    for m in o.data.materials if EINZELN else [mat]:
        nt = m.node_tree
        umleitung = kanal(m, art) if EINZELN and art in ('DIFFUSE','ROUGHNESS') else None
        node = nt.nodes.new('ShaderNodeTexImage'); node.image = img; nt.nodes.active = node
        knoten.append((nt, node, umleitung))
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    hoch = HOCH.get(o.name)   # D450: schlankes Netz, Bild vom hochaufgelösten (Relief in der Normalenkarte)
    kw = dict(margin=MARGIN, use_clear=True)
    if hoch is not None:
        hoch.select_set(True); kw.update(use_selected_to_active=True, cage_extrusion=0.08, max_ray_distance=0.3)
    if EINZELN and art in ('DIFFUSE','ROUGHNESS'):
        bpy.ops.object.bake(type='EMIT', **kw)
    elif art == 'DIFFUSE':
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, **kw)
    elif art == 'ROUGHNESS':
        bpy.ops.object.bake(type='ROUGHNESS', **kw)
    elif art == 'AO':
        bpy.ops.object.bake(type='AO', **kw)
    else:
        bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT', **kw)
    for nt, node, umleitung in knoten:
        nt.nodes.remove(node)
        if umleitung:
            em, alt, aus = umleitung
            nt.nodes.remove(em)
            nt.links.new(alt, aus.inputs['Surface'])
    img.filepath_raw = os.path.abspath(os.path.join(BACKORDNER, dateiname + '.png')); img.file_format = 'PNG'; img.save()
    return img

HOCH = {}   # Name → hochaufgelöste Quelle (D450)
ANTEIL_NIEDRIG = float(os.environ.get('SZENE_NIEDRIG', '0.12'))

def verschiebe(o, mat, gr):
    """D448: Verschiebung des Shaders als Geometrie. Die Mauern des Zielbilds sind grobe Körper (MauerA 6.500 Flächen),
    das Bruchsteinrelief entsteht im Render durch adaptive Unterteilung mit echter Verschiebung — die der Export nicht
    anwenden kann („Modifier is disabled“). Ohne sie wäre die Wand im Spiel eine bemalte Fläche. Also: Höhe (Eingang des
    Displacement-Knotens) als Bild backen, einfach unterteilen bis ~400.000 Flächen, mit dem Bild verschieben (gleiche
    Mitte und Stärke wie im Shader), anwenden. Danach backt die Normale nur noch das Feine (Methode BUMP)."""
    nt = mat.node_tree
    aus_ = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output), None) or next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    if not aus_.inputs['Displacement'].is_linked: print('keine Verschiebung', o.name); return
    dk = aus_.inputs['Displacement'].links[0].from_node
    if dk.type != 'DISPLACEMENT' or not dk.inputs['Height'].is_linked: print('Verschiebung unbekannt', o.name, dk.type); return
    quelle = dk.inputs['Height'].links[0].from_socket
    mitte, staerke = dk.inputs['Midlevel'].default_value, dk.inputs['Scale'].default_value
    alt_surf = aus_.inputs['Surface'].links[0].from_socket if aus_.inputs['Surface'].is_linked else None
    em = nt.nodes.new('ShaderNodeEmission'); nt.links.new(quelle, em.inputs['Color']); nt.links.new(em.outputs[0], aus_.inputs['Surface'])
    img = bpy.data.images.new(o.name + '_hoehe', gr, gr, alpha=False, float_buffer=True); img.colorspace_settings.name = 'Non-Color'
    node = nt.nodes.new('ShaderNodeTexImage'); node.image = img; nt.nodes.active = node
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    methode = mat.displacement_method; mat.displacement_method = 'BUMP'
    bpy.ops.object.bake(type='EMIT', margin=MARGIN, use_clear=True)
    nt.nodes.remove(node); nt.nodes.remove(em)
    if alt_surf is not None: nt.links.new(alt_surf, aus_.inputs['Surface'])
    stufen = max(0, min(4, int(math.log(max(1.0, 400000 / max(1, len(o.data.polygons))), 4))))
    tex = bpy.data.textures.new(o.name + '_hoehe', 'IMAGE'); tex.image = img; tex.extension = 'EXTEND'
    if stufen:
        u = o.modifiers.new('Unterteilen', 'SUBSURF'); u.subdivision_type = 'SIMPLE'; u.levels = stufen; u.render_levels = stufen
        bpy.ops.object.modifier_apply(modifier=u.name)
    d = o.modifiers.new('Relief', 'DISPLACE'); d.texture = tex; d.texture_coords = 'UV'; d.mid_level = mitte; d.strength = staerke
    bpy.ops.object.modifier_apply(modifier=d.name)
    mat.displacement_method = 'BUMP'
    print('verschoben', o.name, 'Stufen', stufen, len(o.data.polygons), 'Flächen, Stärke', round(staerke, 3), flush=True)
    # D450: Bildrate. Das verschobene Netz (0,1–0,6 Mio. Flächen je Mauer, zusammen 2,5 Mio., im Schattenpass doppelt)
    # bleibt nur Quelle; ins Spiel geht eine auf ANTEIL_NIEDRIG gekürzte Fassung, das Relief backt als Normale hinein.
    hoch = o.copy(); hoch.data = o.data.copy(); hoch.name = o.name + '_hoch'; sc.collection.objects.link(hoch); HOCH[o.name] = hoch
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    dz = o.modifiers.new('Niedrig', 'DECIMATE'); dz.ratio = ANTEIL_NIEDRIG; bpy.ops.object.modifier_apply(modifier=dz.name)
    print('niedrig', o.name, len(o.data.polygons), 'Flächen', flush=True)
    bpy.data.images.remove(img); bpy.data.textures.remove(tex)

def textur_material(name, farbe, rauheit, normale, metall=0., ior=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree
    for n in list(nt.nodes): nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled'); nt.links.new(b.outputs['BSDF'], out.inputs['Surface'])
    tf = nt.nodes.new('ShaderNodeTexImage'); tf.image = farbe; nt.links.new(tf.outputs['Color'], b.inputs['Base Color'])
    tr = nt.nodes.new('ShaderNodeTexImage'); tr.image = rauheit; nt.links.new(tr.outputs['Color'], b.inputs['Roughness'])
    tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = normale; nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tn.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    if metall: b.inputs['Metallic'].default_value = metall
    if ior is not None:
        b.inputs['IOR'].default_value = ior
        b.inputs['Transmission Weight'].default_value = 1.
    return m

def atlas_zuordnen(o, farbe, rauheit, normale):
    """Ein UV-Satz und Bildsatz je Bauteil. Glas und Metalle behalten eigene
    Primitive, die Bruchlippe bleibt für die Umrissprobe adressierbar."""
    me = o.data
    while len(me.uv_layers)>1:
        me.uv_layers.remove(me.uv_layers[0])
    if me.uv_layers[0].name != 'Atlas': raise ValueError(f'Atlas fehlt an {o.name}')
    materialien, slots = {}, []
    for mat in me.materials:
        bsdf = werkstoff(mat)
        ior = bsdf.inputs['IOR'].default_value if bsdf.type == 'BSDF_GLASS' else None
        metall = bsdf.inputs['Metallic'].default_value if bsdf.type == 'BSDF_PRINCIPLED' else 0.
        art = 'tex'
        if grundname(mat.name) in ('bruchkante','unterputz','ziegelkern'): art = 'Bruch'
        if metall: art = 'Metall_' + grundname(mat.name)
        if ior is not None: art = 'Glas'
        if art not in materialien:
            materialien[art] = textur_material(o.name+'_'+art, farbe, rauheit, normale, metall, ior)
        slots.append(list(materialien).index(art))
    ids = [slots[p.material_index] for p in me.polygons]
    me.materials.clear()
    for m in materialien.values(): me.materials.append(m)
    for p, slot in zip(me.polygons, ids): p.material_index = slot

def ausschnitt(me, entfernen):
    """Teilflächen abtrennen, UV, Punktattribute und Knotenmatrix erhalten."""
    import bmesh
    rest = len(me.polygons)-len(entfernen)
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.index_update()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index in entfernen], context='FACES')
    bm.to_mesh(me)
    bm.free()
    me.update()
    if len(me.polygons) != rest:
        raise ValueError(f'Abtrennen veränderte weitere Flächen an {me.name}')

def messkopie(o):
    """D1761. Ecken gefügter Hölzer stecken im Nachbarteil und messen dort null, das ganze Brett würde schwarz.
    Die Kopie misst je Fläche 35 % zur Mitte hin und 3 mm davor, die Flächenecken behalten ihre Reihenfolge."""
    me = o.data
    punkte, flaechen = [], []
    for p in me.polygons:
        flaechen.append(range(len(punkte), len(punkte)+len(p.vertices)))
        punkte += [me.vertices[i].co.lerp(p.center,.35)+p.normal*.003 for i in p.vertices]
    netz = bpy.data.meshes.new('Messkopie')
    netz.from_pydata(punkte, [], [list(f) for f in flaechen])
    if len(netz.loops) != len(me.loops): raise ValueError(f'Messkopie passt nicht zu {o.name}')
    for m in me.materials: netz.materials.append(m)
    netz.polygons.foreach_set('material_index', [p.material_index for p in me.polygons])
    kopie = bpy.data.objects.new('Messkopie', netz)
    kopie.matrix_world = o.matrix_world
    sc.collection.objects.link(kopie)
    return kopie

def backe_ecken(o, name, **bake):
    """Farbe je Flächenecke, bei `messpunkte` der Ortsakte an der Messkopie."""
    kopie = messkopie(o) if grundname(o.name) in EXPORT.get('messpunkte', []) else None
    ziel = kopie or o
    farbe = ziel.data.color_attributes.new(name=name, type='FLOAT_COLOR', domain='CORNER')
    ziel.data.color_attributes.active_color = farbe
    bpy.ops.object.select_all(action='DESELECT')
    ziel.select_set(True)
    bpy.context.view_layer.objects.active = ziel
    if 'FINISHED' not in bpy.ops.object.bake(target='VERTEX_COLORS', use_clear=True, **bake):
        raise RuntimeError(f'{name} fehlgeschlagen: {o.name}')
    werte = [tuple(x.color[:3]) for x in farbe.data]
    if kopie:
        netz = kopie.data
        bpy.data.objects.remove(kopie, do_unlink=True)
        bpy.data.meshes.remove(netz)
    else:
        ziel.data.color_attributes.remove(farbe)
    return werte

def verdeckung(objekte, licht):
    """D159 direkt auf Flächenecken. Alle Hausnetze einschließlich später
    instanzierter Blätter stehen für diesen Durchgang noch ungeteilt da."""
    blattwerte, auswahl = [], []
    sc.render.bake.target = 'VERTEX_COLORS'
    for o in sorted(objekte, key=lambda x:x.pass_index):
        me = o.data
        werte = [max(0.,min(1.,w[0])) for w in backe_ecken(o, 'Verdeckung', type='AO')]
        # glTF-Attribute liegen an Punkten. Die Ecken einer geteilten Kante
        # tragen ihren Mittelwert, die Blätter einen Wert je Instanz.
        punkte = [[] for _ in me.vertices]
        for e,w in zip(me.loops, werte): punkte[e.vertex_index].append(w)
        himmel = me.attributes.new(name='_himmel', type='FLOAT', domain='POINT')
        for p,werte_am_punkt in zip(himmel.data,punkte):
            p.value = sum(werte_am_punkt)/len(werte_am_punkt) if werte_am_punkt else 1.
        ecken = licht[o.name]
        if len(ecken) != len(werte): raise ValueError(f'Umlicht passt nicht zu {o.name}')
        punkte = [[] for _ in me.vertices]
        for e,w in zip(me.loops, ecken): punkte[e.vertex_index].append(w)
        farbig = me.attributes.new(name='_umlicht', type='FLOAT_VECTOR', domain='POINT')
        mittel = [[sum(k)/len(am_punkt) for k in zip(*am_punkt)] if am_punkt else [0.,0.,0.] for am_punkt in punkte]
        if grundname(o.name) in EXPORT.get('lichtraster', {}):
            from lichtraster import glaette
            mittel = glaette(me, mittel, .2)
        for p,am_punkt,wert in zip(farbig.data,punkte,mittel):
            if am_punkt: p.vector = wert
        blaetter = [p for p in me.polygons if grundname(me.materials[p.material_index].name) in EXPORT['auslassen']]
        if blaetter:
            # Siedlung.efeublatt erzeugt sechs Dreiecke pro Spreite.
            if len(blaetter)%6 or any(len(p.vertices)!=3 for p in blaetter):
                raise ValueError(f'Blattfaltung stimmt nicht: {o.name}')
            for j in range(0,len(blaetter),6):
                spreite = [i for p in blaetter[j:j+6] for i in p.loop_indices]
                blattwerte.append([sum(ecken[i][k] for i in spreite)/18 for k in range(3)])
            auswahl.append((me, {p.index for p in blaetter}))
    sc.render.bake.target = 'IMAGE_TEXTURES'
    if EXPORT['auslassen'] and not blattwerte:
        raise ValueError(f"Keine Blattflächen mit diesen Materialien: {EXPORT['auslassen']}")
    for me, ids in auswahl:
        ausschnitt(me, ids)
        for i in reversed(range(len(me.materials))):
            if grundname(me.materials[i].name) in EXPORT['auslassen']: me.materials.pop(index=i)
    if blattwerte:
        with open(os.path.join(ZIEL,NAME+'-efeu-ao.json'),'w') as f:
            json.dump(blattwerte,f)

UMLICHT_TEILER = 4.   # Speicherbereich 0..1 für Licht bis 4 (Bestrahlungsstärke durch Pi, Blender-Einheiten)
def umlicht(objekte, umfeld):
    """Licht der ganzen Szene ohne direkte Sonne: Himmel zwischen den Bäumen, Rückstrahlung von Boden, Laub und
    besonnten Nachbarflächen. Die Verdeckung aus `verdeckung` kennt nur das Haus selbst, die Wand bekam im Spiel
    deshalb zweieinhalbmal so viel Himmel wie im Render. Rückgabe je Netz: ein RGB je Flächenecke, geteilt."""
    vorher = {o: o.hide_render for o in sc.objects}
    for o in sc.objects: o.hide_render = not (o in objekte or o in umfeld)
    sonnen = [o for o in umfeld if o.type == 'LIGHT' and o.data.type == 'SUN']
    if not sonnen: raise ValueError('Umlicht braucht die Sonne der Szene')
    himmel = [n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND']
    staerken = [n.inputs['Strength'].default_value for n in himmel]
    proben, sc.cycles.samples = sc.cycles.samples, 256
    sc.render.bake.target = 'VERTEX_COLORS'
    summe = {}
    for anteil in ('himmel', 'sonne'):
        for o in sonnen: o.hide_render = anteil == 'himmel'
        for n,s in zip(himmel, staerken): n.inputs['Strength'].default_value = s if anteil == 'himmel' else 0.
        for o in objekte:
            filter_ = {'DIRECT','INDIRECT'} if anteil == 'himmel' else {'INDIRECT'}
            alt = summe.get(o.name)
            neu = [tuple(max(0., k) for k in w) for w in backe_ecken(o, 'Umlicht', type='DIFFUSE', pass_filter=filter_)]
            summe[o.name] = neu if alt is None else [tuple(a+b for a,b in zip(u,v)) for u,v in zip(alt,neu)]
        print('UMLICHT', anteil, flush=True)
    for n,s in zip(himmel, staerken): n.inputs['Strength'].default_value = s
    sc.cycles.samples = proben; sc.render.bake.target = 'IMAGE_TEXTURES'
    for o,v in vorher.items(): o.hide_render = v
    return {n: [tuple(min(1., k/UMLICHT_TEILER) for k in w) for w in werte] for n,werte in summe.items()}

def trenne_fluegel(o, bereich):
    # Der Editiermodus beim Entfalten darf die Flächen neu sortieren.
    marke = o.data.attributes['Fluegel']
    ids = {i for i,p in enumerate(marke.data) if p.value}
    o.data.attributes.remove(marke)
    if len(ids) != bereich[1]-bereich[0]:
        raise ValueError(f'Türblatt beim Backen verändert: {bereich}')
    blatt = o.copy()
    blatt.data = o.data.copy()
    blatt.name = 'Tuerblatt'
    sc.collection.objects.link(blatt)
    ausschnitt(blatt.data, set(range(len(o.data.polygons)))-ids)
    ausschnitt(o.data, ids)
    return blatt

def backe_vertexfarbe(o, mat):
    if not o.data.color_attributes:
        o.data.color_attributes.new(name='Color', type='BYTE_COLOR', domain='CORNER')
    o.data.color_attributes.active_color = o.data.color_attributes['Color']
    sc.render.bake.target = 'VERTEX_COLORS'
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, use_clear=True)
    sc.render.bake.target = 'IMAGE_TEXTURES'
    # danach **ein** schlichtes Material mit Vertexfarbe fuer alles Gruen: der Export traegt COLOR_0,
    # die Engine den Rest. Ein Material je Objekt (erster Export) machte aus den 105 vereinigten
    # Waldkronen ein Netz mit 105 Primitiven und einem Material-Array — die Engine las das Array
    # als leeres Material und zeichnete die Kronen weiss.
    m = bpy.data.materials.get('Gruen_vc')
    if m is None:
        m = bpy.data.materials.new('Gruen_vc'); m.use_nodes = True; nt = m.node_tree
        for n in list(nt.nodes): nt.nodes.remove(n)
        out = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled'); nt.links.new(b.outputs['BSDF'], out.inputs['Surface'])
        a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Color'; nt.links.new(a.outputs['Color'], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.9
    o.data.materials.clear(); o.data.materials.append(m)

def exportiere(objekte, pfad):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objekte: o.select_set(True)
    bpy.context.view_layer.objects.active = objekte[0]
    bpy.ops.export_scene.gltf(filepath=pfad, export_format='GLB', use_selection=True, export_apply=True,
                              export_image_format='AUTO', export_texcoords=True, export_normals=True, export_materials='EXPORT',
                              export_animations=False, export_yup=True, **({'export_attributes':True} if EINZELN else {}))

os.makedirs(BACKORDNER, exist_ok=True)
cycles_gpu()
t0 = time.time()
# Modifikatoren (Verwitterung, Kante) beim Backen anwenden, damit UV und Normale zur Endform passen
def gruppe_von(name):
    """Kleinteile zu einem Objekt je Gruppe: ein Baum ist Stamm + Aeste + Anlauf, Geroell ist Geroell.
    Sonst backt der Export 130 Aeste einzeln (gemessen: 12 s je Objekt, 26 Minuten fuer nichts)."""
    # Held0_…, HeldN1_…, Weide5_… — als Muster, nicht als Liste: die feste Liste bis Weide4_ liess die
    # Rahmenweide der zweiten Szene (Weide5) mit 30 einzeln gebackenen Ruten durch (D155)
    if EINZELN: return name
    m = re.match(r'^(HeldN?\d+_|Weide\d+_)', name)
    if m and ('_Stamm' in name or '_Ast' in name or '_Anlauf' in name or '_Rute' in name): return m.group(1) + 'Holz'
    if name.startswith('Wasserblock'): return 'Wasserbloecke'
    if name.startswith('Geroell'): return 'Geroell'
    if name.startswith('Wurzel'): return 'Wurzeln'
    if name.startswith('Moosblock'): return 'Moosbloecke'
    if name.startswith('Becken') and not name.endswith('_Wasser'): return 'Becken'
    if ZIELSZENE and re.match(r'^(Fels|FelsR)\d+$', name): return name   # D448: Scan-Felsen einzeln (eigenes Material, Relief)
    if ZIELSZENE:   # alle Kleinteile je Gattung zu einem Objekt (900 Moospolster backt niemand einzeln)
        for p_ in ZIEL_BAU + ('MauerA_Kronstein', 'MauerB_Kronstein', 'MauerC_Kronstein', 'Stuetzmauer_Kronstein', 'MauerA_Schutt', 'MauerB_Schutt', 'MauerC_Schutt'):
            if name.startswith(p_): return p_
    return name

def bestandsliste(haus):
    # Noch vor der Auftrennung der Blattnetze und vor dem Kopieren der
    # geteilten Netze. Auch verborgene Importvorlagen sind Teil der Datei.
    import csv
    from collections import Counter
    netze = Counter(o.data.name for o in sc.objects if o.type == 'MESH')
    with open(os.path.join(BACKORDNER,'bestand.tsv'),'w',encoding='utf8',newline='') as f:
        tabelle = csv.writer(f, delimiter='\t')
        tabelle.writerow(['Objekt','Art','Im Render','Netz','Nutzer','Werkstoffe','Karten','Ort XYZ (m)',
                           'Matrix in Hausachsen','Dreiecke','Zuordnung'])
        for o in sorted(sc.objects, key=lambda a:(a.pass_index,a.name)):
            me = o.data if o.type == 'MESH' else None
            stoffe = [m for m in me.materials if m] if me else []
            karten = sorted({n.image.name for m in stoffe if m.node_tree for n in m.node_tree.nodes
                             if n.type == 'TEX_IMAGE' and n.image})
            if o.hide_render:
                ziel = 'Ausgeblendete Quelle'
            elif o in haus:
                ziel = 'Bauteiltabelle, Nr. '+str(o.pass_index)
            elif not me:
                ziel = 'Ortsakte, Kamera und Licht'
            elif any(m.name.startswith('Laub und Moos') for m in stoffe):
                ziel = 'Spielgelände'
            else:
                ziel = 'Umfeldtabelle und Standortregister'
            tabelle.writerow([o.name,o.type,int(not o.hide_render),me.name if me else '',
                               netze[me.name] if me else 0,', '.join(m.name for m in stoffe),', '.join(karten),
                               tuple(o.matrix_world.translation),tuple(tuple(r) for r in o.matrix_world),
                               sum(len(p.vertices)-2 for p in me.polygons) if me else 0,ziel])


roh = [o for o in list(sc.objects) if ist_bau(o)]
if EINZELN:
    bestandsliste(roh)
    fehlt = set(ZIEL_BAU)-{grundname(o.name) for o in roh}
    if fehlt: raise ValueError(f'Bauteile fehlen in der Szene: {sorted(fehlt)}')
    bestand = AKTE.get('hausbau',{}).get('bestand')
    if bestand:
        anzahl = sum(len(p.vertices)-2 for o in roh for p in o.data.polygons)
        if len(roh) != bestand['teile'] or anzahl != bestand['dreiecke']:
            raise ValueError(f'Abweichung zur Ortsakte vor dem Backen: {len(roh)} Teile, {anzahl} Dreiecke')
        # Mesh.validate im glTF-Export behält von Flächen auf denselben Ecken nur eine. Die Zahl steht in der Akte,
        # damit jeder andere Verlust im Spiel weiter auffällt.
        doppelt = 0
        for o in roh:
            gesehen = set()
            for p in o.data.polygons:
                ecken = frozenset(p.vertices)
                if ecken in gesehen: doppelt += len(p.vertices)-2
                gesehen.add(ecken)
        if doppelt != bestand.get('doppelt', 0): raise ValueError(f'{doppelt} doppelte Dreiecke, Ortsakte nennt {bestand.get("doppelt", 0)}')
    UMFELD = {o for o in sc.objects if not o.hide_render and o not in roh}
    for o in sc.objects: o.hide_render = o not in roh
if ZIELSZENE:
    # D448: Flächenbudget je Gattung. Die Zielbild-Szene hat an der Ruine 5,4 Mio. Flächen (Rindenstreu allein 1,5 Mio.,
    # Versturz 0,54 Mio.) — das Zusammenfügen sprengte den Speicher (Exit 137, dreimal), und im Spiel wäre es zu viel.
    # Die Mauern behalten ihre volle Auflösung (Flo: „die Wand muss 1:1 dem Zielbild entsprechen“), Kleinteile werden
    # auf das Budget reduziert (Decimate, Kollaps). Netze sind geteilt: je Netz einmal, als Kopie für alle Nutzer.
    # D450 (Bildrate, Ziel 30 B/s am M1): Budgets gegenüber D448 etwa gedrittelt; die Scan-Normalen tragen das Feine
    BUDGET = EXPORT['budget']
    gattung = grundname if EINZELN else lambda n: re.match(r'^[A-Za-z]+(_Schutt|_Kronstein)?', n).group(0)
    summe = {}
    for o in roh:
        k = gattung(o.name)
        if o.type == 'MESH': summe[k] = summe.get(k, 0) + len(o.data.polygons)
    neu = {}
    for o in roh:
        k = gattung(o.name)
        if o.type != 'MESH' or k not in BUDGET or summe[k] <= BUDGET[k]: continue
        if o.data.name not in neu:
            kopie = o.data.copy(); tmp = bpy.data.objects.new('_dez', kopie); sc.collection.objects.link(tmp)
            mod = tmp.modifiers.new('Dez', 'DECIMATE'); mod.ratio = BUDGET[k] / summe[k]
            bpy.ops.object.select_all(action='DESELECT'); tmp.select_set(True); bpy.context.view_layer.objects.active = tmp
            bpy.ops.object.modifier_apply(modifier='Dez')
            neu[o.data.name] = tmp.data; bpy.data.objects.remove(tmp, do_unlink=True)
        o.data = neu[o.data.name]
    bpy.data.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)
    print('ZIELSZENE reduziert', {k: '%d → %d' % (v, BUDGET[k]) for k, v in summe.items() if k in BUDGET and v > BUDGET[k]}, flush=True)
gruppen = {}
for o in roh:
    o = zu_mesh(o)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers):
        try: bpy.ops.object.modifier_apply(modifier=m.name)
        except Exception as e: print('Modifikator', o.name, m.name, e)
    if len(o.data.polygons) == 0 or not o.data.materials: continue
    gruppen.setdefault(gruppe_von(o.name), []).append(o)
if ZIELSZENE:
    import resource
    for g_, os_ in gruppen.items():
        print('GRUPPE', g_, len(os_), 'Obj', sum(len(x.data.polygons) for x in os_), 'Fl', len({x.data.name for x in os_}), 'Netze',
              '%.0f MB' % (resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 2**20), flush=True)

zusammen = []
for gname, objs in gruppen.items():
    if ZIELSZENE or EINZELN:   # geteilte Netze (Scan-Vorlagen) vor dem Zusammenfügen lösen — sonst wächst das geteilte Netz in jede
        for x in objs:   # spätere Gruppe mit (gemessen: Becken 56,7 Mio. Flächen, Exit 137)
            if x.data.users > 1: x.data = x.data.copy()
    if len(objs) > 1:
        # Materialien vorher vereinheitlichen: gleiche Gattung, ein Material — sonst hat das Ergebnis n Slots
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active; o.name = gname
        while len(o.data.materials) > 1: o.data.materials.pop(index=len(o.data.materials) - 1)
        for pidx in range(len(o.data.polygons)): o.data.polygons[pidx].material_index = 0
    else:
        o = objs[0]; o.name = gname
    zusammen.append(o)
    if ZIELSZENE: print('VEREINT', gname, len(objs), len(o.data.polygons), 'Fl, ausgewählt waren', len(bpy.context.selected_objects),
                        '%.0f MB' % (resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 2**20), flush=True)
if ZIELSZENE and os.environ.get('SZENE_NURGRUPPEN') == '1': sys.exit(0)
if EINZELN:
    raster = EXPORT.get('lichtraster', {})
    if raster:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        from lichtraster import raste
        gezielt = [o for o in zusammen if grundname(o.name) in raster]
        if {grundname(o.name) for o in gezielt} != set(raster): raise ValueError(f'Netze für das Lichtraster fehlen: {sorted(raster)}')
        mehr = sum(raste(o, raster[grundname(o.name)]) for o in gezielt)
        soll = AKTE.get('hausbau',{}).get('bestand',{}).get('raster', 0)
        if mehr != soll: raise ValueError(f'Lichtraster ergibt {mehr} zusätzliche Dreiecke, Ortsakte nennt {soll}')
    # Ohne geteilte Kanten mittelte ein Punkt die helle Vorderseite mit der dunklen Unterseite.
    import bmesh
    for o in zusammen:
        if grundname(o.name) not in EXPORT.get('messpunkte', []): continue
        bm = bmesh.new(); bm.from_mesh(o.data)
        # Doppelte Flächen vorher entfernen. Nach dem Teilen erkennt der glTF-Export sie nicht mehr.
        gesehen, zweite = set(), []
        for f in bm.faces:
            ecken = frozenset(v.index for v in f.verts)
            if ecken in gesehen: zweite.append(f)
            gesehen.add(ecken)
        bmesh.ops.delete(bm, geom=zweite, context='FACES_ONLY')
        bmesh.ops.split_edges(bm, edges=[k for k in bm.edges if len(k.link_faces) != 2 or k.calc_face_angle(math.pi) > math.radians(30)])
        bm.to_mesh(o.data); bm.free(); o.data.update()
    verdeckung(zusammen, umlicht(zusammen, UMFELD))
bauten = []
for o in zusammen:
    gr = GROESSE * 4 if o.name == 'WaldHolz' else GROESSE * 2 if o.name.startswith(('MauerA', 'MauerB', 'Stuetzmauer', 'Hof', 'Geroell', 'Moosbloecke', 'Wurzeln')) or o.name.endswith('Holz') else GROESSE
    if not o.data.materials: continue
    if EINZELN:
        gr = EXPORT['atlas'].get(o.name, EXPORT['atlas'].get(grundname(o.name), GROESSE))
        if not 0 < gr <= 2048: raise ValueError(f'Atlasgröße {gr} an {o.name}')
        tuer = EXPORT.get('tuer')
        fluegel = tuer and o.name == tuer['name']
        if fluegel:
            von,bis = tuer['bereich']
            if not 0 <= von < bis <= len(o.data.polygons):
                raise ValueError(f'Ungültiger Ausschnitt am Türblatt: {von}–{bis}')
            marke = o.data.attributes.new(name='Fluegel', type='INT', domain='FACE')
            for i in range(von,bis): marke.data[i].value = 1
        for i in range(len(o.data.materials)):
            o.data.materials[i] = o.data.materials[i].copy()
        uv(o)
        for a in sc.objects: a.hide_render = a != o
        print('backe', o.name, len(o.data.polygons), gr, flush=True)
        f = backe_bild(o, None, 'DIFFUSE', gr, o.name + '_farbe')
        r = backe_bild(o, None, 'ROUGHNESS', gr, o.name + '_rauheit')
        n = backe_bild(o, None, 'NORMAL', gr, o.name + '_normale')
        atlas_zuordnen(o,f,r,n)
        bauten.append(o)
        if fluegel:
            bauten.append(trenne_fluegel(o, tuer['bereich']))
        print('gebacken', o.name, gr, '%.0f s' % (time.time() - t0), flush=True)
        continue
    mat = o.data.materials[0].copy(); o.data.materials[0] = mat
    uv(o)
    if ZIELSZENE:   # D448: nur das gebackene Objekt rendern — sonst lädt Cycles je Bake alle Scans der Szene (8 GB, Exit 137)
        for a in sc.objects: a.hide_render = a is not o
        print('backe', o.name, len(o.data.polygons), gr, flush=True)
        if re.match(r'^(MauerA|MauerB|MauerC|Stuetzmauer)(_Bogen)?$|^(Fels|FelsR)\d+$|^(Hof|Balken)$', o.name): verschiebe(o, mat, gr)
        # Übrige Scans: Verschiebung nur als Relief in die Normale. Mit BOTH auf dem groben (oder gekürzten) Netz verschob der
        # Bake die Ecken selbst und lieferte schwarzblaue Facetten (Probe 1: Steine am Becken)
        mat.displacement_method = 'BUMP'
    f = backe_bild(o, mat, 'DIFFUSE', gr, o.name + '_farbe')
    # AO in die Grundfarbe multiplizieren: die Mikroverdeckung in Fugen und Kerben, die der
    # SSAO-Pass bei einem Pixel Breite nicht mehr aufloest (Reichweite oben, D159)
    ao = backe_bild(o, mat, 'AO', gr, o.name + '_ao')
    try:
        import numpy as np
        pf = np.empty(len(f.pixels), dtype=np.float32); pa = np.empty(len(ao.pixels), dtype=np.float32)
        f.pixels.foreach_get(pf); ao.pixels.foreach_get(pa)
        # Weich und mit Boden: Exponent 1,2 ohne Boden machte die Schattenseite der Mauer im Spiel
        # zu Schwarz (#000000 gemessen, D155) — Verdeckung soll zeichnen, nicht loeschen.
        # Boden 0,35 -> 0,55 (D159): Das AO misst jetzt nur noch die Fuge (0,35 m statt 8 m), die grosse
        # Verdeckung kommt aus dem SSAO-Pass. Zwei schwache Faktoren uebereinander statt einem starken.
        for k in range(3): pf[k::4] *= 0.55 + 0.45 * np.clip(pa[k::4], 0.0, 1.0) ** 0.7
        f.pixels.foreach_set(pf); f.save()
    except Exception as e:
        print('AO-Multiplikation', o.name, e)
    r = backe_bild(o, mat, 'ROUGHNESS', gr // 2, o.name + '_rauheit')
    n = backe_bild(o, mat, 'NORMAL', gr, o.name + '_normale')
    if o.name in HOCH: bpy.data.objects.remove(HOCH.pop(o.name), do_unlink=True)
    o.data.materials.clear(); o.data.materials.append(textur_material(o.name + '_tex', f, r, n))
    bauten.append(o); print('gebacken', o.name, gr, '%.0f s' % (time.time() - t0))
gruen = []
roh_gruen = [o for o in list(sc.objects) if ist_gruen(o)]
# Waldstaemme: Kurven grob aufloesen, zu Netzen, zu einem Objekt (gemessen: 180 feine Staemme = 1,2 M Ecken, Smart-UV haengt)
staemme = []
holz = [o for o in roh_gruen if ist_waldholz(o)]
roh_gruen = [o for o in roh_gruen if not ist_waldholz(o)]   # vor dem Wandeln trennen: `convert` aendert das Objekt in place
for o in holz:
    if o.type == 'CURVE': o.data.resolution_u = 3; o.data.bevel_resolution = 2
    staemme.append(zu_mesh(o))
if staemme:
    bpy.ops.object.select_all(action='DESELECT')
    for o in staemme: o.select_set(True)
    bpy.context.view_layer.objects.active = staemme[0]; bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = 'WaldHolz'
    while len(o.data.materials) > 1: o.data.materials.pop(index=len(o.data.materials) - 1)
    roh_gruen.append(o)
for o in roh_gruen:
    if ZIELSZENE:
        for a in sc.objects: a.hide_render = a is not o
    backe_vertexfarbe(o, o.data.materials[0]); gruen.append(o); print('vertexfarbe', o.name, len(o.data.vertices))
# Waldkronen zu einem Netz je Art (Laub / Nadeln): 180 Objekte waeren 180 Aufrufe je Bild
for art, endung in (('WaldLaub', '_Krone'), ('WaldNadeln', '_Nadeln')):
    teile = [o for o in gruen if o.name.startswith('Wald') and o.name.endswith(endung)]
    if len(teile) > 1:
        bpy.ops.object.select_all(action='DESELECT')
        for o in teile: o.select_set(True)
        bpy.context.view_layer.objects.active = teile[0]; bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active; o.name = art
        gruen = [g for g in gruen if g not in teile] + [o]
wasser = [o for o in sc.objects if ist_wasser(o)]
for o in wasser: o.data.materials.clear()
if EXPORT.get('boden',True):
    meta = json.load(open(os.environ.get('SZENE_TERRAIN', '.cache/blender/terrain.json')))
else:
    meta = dict(cx=AKTE['ursprung']['x'], cz=AKTE['ursprung']['z'], h0=AKTE['h0'])
for a in sc.objects: a.hide_render = False
if bauten: exportiere(bauten, os.path.abspath(os.path.join(ZIEL, NAME + '-bauten.glb')))
if gruen: exportiere(gruen, os.path.abspath(os.path.join(ZIEL, NAME + '-gruen.glb')))
if wasser: exportiere(wasser, os.path.abspath(os.path.join(ZIEL, NAME + '-wasser.glb')))
reg = {'name': NAME, 'ursprung': {'x': meta['cx'], 'z': meta['cz']}, 'h0': meta['h0'],
       # Freihaltung: die Engine setzt hier keine eigenen Baeume (Radius wie `wald(... ausschluss)` im Szenenbau)
       # und keine Streuschicht im Hof (Radius der Plattenflaeche) — sonst wachsen Fichten durch die Mauer.
       # `haeuser`: dasselbe Loch wie `loch_im_fernen(hs, 160)` im Szenenbau — sonst steht ein OSM-Hof der Engine vor dem Steg
       'frei': {'x': meta['cx'] - 1.0, 'z': meta['cz'] + 0.5, 'props': 150.0, 'streu': 9.0 if NAME == 'felsmulde' else 0.0, 'haeuser': 160.0},
       'dateien': [f for f, l in (('bauten', bauten), ('gruen', gruen), ('wasser', wasser)) if l],
       'objekte': {'bauten': [o.name for o in bauten], 'gruen': [o.name for o in gruen], 'wasser': [o.name for o in wasser]}}
if EINZELN:
    # Freihaltung durch die konkrete Gebäude- und Pflanzenauswahl des Spiels.
    reg['region'] = AKTE['region']
    reg['frei'] = {'x': meta['cx']+MITTE[0], 'z': meta['cz']-MITTE[1], 'props': 0., 'streu': 0., 'haeuser': 0.}
elif NAME == 'felsmulde':   # nur diese Szene ebnet eine Terrasse (szene_felsmulde); die Engine muss dieselbe kennen
    reg['terrasse'] = {'x': meta['cx']+MITTE[0], 'z': meta['cz']-MITTE[1], 'rInnen': 12.0, 'rAussen': 22.0}
# Register: eine Datei fuer alle Bauwerke (Engine und Tore lesen dieselbe Liste — D137: Listen kommen aus dem Werkzeug)
regpfad = os.path.join(ZIEL, 'register.json')
register = json.load(open(regpfad)) if os.path.exists(regpfad) else {'bauwerke': []}
register['bauwerke'] = [b for b in register['bauwerke'] if b['name'] != NAME] + [reg]
json.dump(register, open(regpfad, 'w'), indent=1, ensure_ascii=False)
print('fertig', NAME, len(bauten), 'Bauten', len(gruen), 'Gruen', len(wasser), 'Wasser', '%.0f s' % (time.time() - t0))
