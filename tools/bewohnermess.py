"""
BRACHLAND — Knete messen (D590): woran ein Bewohnergesicht wie Knete wirkt, gemessen an der gepackten Datei.

    blender --background --factory-startup --python tools/bewohnermess.py -- public/figuren/bewohner/<figur>.glb [bericht.json]

Misst im Gesicht (Vertices mit Hauptgewicht am Kopfknochen, vor den Ohren, unter dem Haaransatz), in den Karten,
die das Spiel lädt:
  * Rauheit: Mittel und Streuung im Gesicht, Mittel in T-Zone (Stirn, Nase), Wangen, Lippen;
  * Grundfarbe: Streuung von Helligkeit und Rötung (a* in Lab) im Gesicht, Anteil bläulicher Texel (Adern);
  * Normale: Auflösung (Texel je cm im Gesicht) und Feinanteil (mittlere Abweichung von der flachen Normale);
  * Material: Erweiterungen (Unterhautstreuung, Schimmer, Klarlack) — seit D590 setzt sie der Spielshader
    (`src/spieler/hautmaterial.ts`), nicht die Datei; Augen (eigene Hornhaut, Tränenrand);
  * Haar: Art der Geometrie (Schalen = gestapelte Hüllen derselben Fläche, Karten = einzelne Bänder).
Ausgabe als JSON (stdout, optional Datei). Reine Messung, kein Bau.
"""
import bpy, sys, os, json, math
import numpy as np

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def pixel(im):
    w, h = im.size; a = np.zeros(w * h * 4, np.float32); im.pixels.foreach_get(a)
    return a.reshape(h, w, 4)


def lab_a(rgb):
    """a* (rot–grün) aus sRGB 0…1, grob nach CIE."""
    lin = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = lin @ M.T / np.array([0.9505, 1.0, 1.089])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return 500 * (f[:, 0] - f[:, 1]), 116 * f[:, 1] - 16


def main(pfad):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=pfad)
    erg = {'datei': os.path.basename(pfad)}
    netze = [o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.name.endswith('_LOD1') and not o.get('lod')]
    def matname(o): return o.data.materials[0].name.split('.')[0] if o.data.materials else ''
    haut = [o for o in netze if matname(o) in ('Haut_Kleid', 'Haut')]
    # glTF-Erweiterungen des Hautmaterials (Importer legt sie als Principled-Eingänge an)
    # Seit D590 trägt der Kopf ein eigenes Material (`Haut_Kopf`, eigene Karte); gemessen wird, was das Gesicht trägt
    alle_mats = [m for o_ in haut for m in o_.data.materials if m]
    mat = next((m for m in alle_mats if m.name.split('.')[0] == 'Haut_Kopf'), haut[0].data.materials[0])
    erg['gesichtsmaterial'] = mat.name.split('.')[0]
    p = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    erg['material'] = {
        'unterhaut_gewicht': p.inputs['Subsurface Weight'].default_value,
        'schimmer': p.inputs['Sheen Weight'].default_value,
        'klarlack': p.inputs['Coat Weight'].default_value,
    }
    bilder = {}
    for n in mat.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image:
            ziel = [l.to_socket.name for l in n.outputs['Color'].links] + [l.to_node.type for l in n.outputs['Color'].links]
            art = 'normal' if 'NORMAL_MAP' in ziel else 'rau' if any('SEPARATE' in z for z in ziel) else 'farbe'
            bilder[art] = n.image
    o = max(haut, key=lambda x: len(x.data.vertices))
    me = o.data
    # Gesicht: Vertices mit Hauptgewicht Kopf, vorn
    gi = {g.index: g.name for g in o.vertex_groups}
    dom = np.array([gi.get(max(v.groups, key=lambda g: g.weight).group, '') if v.groups else '' for v in me.vertices])
    co = np.array([v.co for v in me.vertices])
    kopf = np.isin(dom, ['Head', 'head'])
    kc = co[kopf]
    # Blender-Import: Z hoch, Gesicht schaut nach −Y oder +Y; vorn = Seite der Nasenspitze (grösste |Y| bei x≈0)
    mitte = kc.mean(0); schmal = np.abs(kc[:, 0] - mitte[0]) < 0.01
    vorn_y = kc[schmal][np.argmax(np.abs(kc[schmal, 1] - mitte[1])), 1]; sv = np.sign(vorn_y - mitte[1])
    zmin, zmax = kc[:, 2].min(), kc[:, 2].max()
    rel = (co[:, 2] - zmin) / (zmax - zmin)
    gesicht = kopf & ((co[:, 1] - mitte[1]) * sv > 0.03) & (rel < 0.78) & (rel > 0.05)
    # UV je Vertex (erste Schleife)
    uv = np.zeros((len(me.vertices), 2))
    ul = me.uv_layers.active.data
    for l in me.loops: uv[l.vertex_index] = ul[l.index].uv
    fu = uv[gesicht]
    erg['gesicht_vertices'] = int(gesicht.sum())
    def proben(im, maske_uv):
        P = pixel(im); h, w = P.shape[:2]
        xi = np.clip((maske_uv[:, 0] % 1) * w, 0, w - 1).astype(int); yi = np.clip((maske_uv[:, 1] % 1) * h, 0, h - 1).astype(int)
        return P[yi, xi]
    # Zonen im Gesicht
    x = co[:, 0] - mitte[0]; zr = rel
    tzone = gesicht & (np.abs(x) < 0.018) & (zr > 0.35)
    wange = gesicht & (np.abs(x) > 0.035) & (zr > 0.3) & (zr < 0.55)
    lippen = np.zeros(len(co), bool)
    if 'lips' in [g.name for g in o.vertex_groups]: pass
    lippen = gesicht & (np.abs(x) < 0.022) & (zr > 0.18) & (zr < 0.3)
    if 'rau' in bilder:
        r = lambda m: proben(bilder['rau'], uv[m])[:, 1]
        rg = r(gesicht)
        erg['rauheit'] = {'gesicht_mittel': float(rg.mean()), 'gesicht_streuung': float(rg.std()),
                          'tzone': float(r(tzone).mean()) if tzone.any() else None, 'wange': float(r(wange).mean()) if wange.any() else None,
                          'lippen': float(r(lippen).mean()) if lippen.any() else None}
    if 'farbe' in bilder:
        f = proben(bilder['farbe'], fu)[:, :3]
        a, L = lab_a(f)
        blau = (f[:, 2] > f[:, 0] * 0.95)
        erg['farbe'] = {'L_streuung': float(L.std()), 'a_mittel': float(a.mean()), 'a_streuung': float(a.std()), 'bläulich_anteil': float(blau.mean())}
    if 'normal' in bilder:
        n = proben(bilder['normal'], fu)[:, :3] * 2 - 1
        dev = np.sqrt(n[:, 0] ** 2 + n[:, 1] ** 2)
        # Texeldichte: UV-Fläche zu Weltfläche über die Gesichtsdreiecke
        w = bilder['normal'].size[0]
        fl_w = fl_uv = 0.0
        for poly in me.polygons:
            if not gesicht[poly.vertices[0]]: continue
            vs = [co[i] for i in poly.vertices]; us = [uv[i] for i in poly.vertices]
            for k in range(1, len(vs) - 1):
                fl_w += np.linalg.norm(np.cross(vs[k] - vs[0], vs[k + 1] - vs[0])) / 2
                fl_uv += abs(np.cross(us[k] - us[0], us[k + 1] - us[0])) / 2
        erg['normale'] = {'karte_px': w, 'texel_je_cm': float(math.sqrt(fl_uv * w * w / max(fl_w, 1e-9)) / 100),
                          'feinanteil': float(dev.mean()), 'pore_px_bei_0_1mm': None}
        erg['normale']['pore_sichtbar'] = erg['normale']['texel_je_cm'] >= 20     # Poren ~0,1–0,3 mm: brauchen ≳ 20 Texel/cm
    # Augen
    augen = [o for o in netze if matname(o) == 'Auge']
    ae = {}
    if augen:
        am = augen[0].data.materials[0]; ap = next(n for n in am.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        import bmesh
        bm = bmesh.new(); bm.from_mesh(augen[0].data)
        inseln = 0; gesehen = set()
        for v in bm.verts:
            if v.index in gesehen: continue
            inseln += 1; st = [v]
            while st:
                q = st.pop()
                if q.index in gesehen: continue
                gesehen.add(q.index); st += [e.other_vert(q) for e in q.link_edges]
        bm.free()
        ae = {'rauheit': ap.inputs['Roughness'].default_value, 'klarlack': ap.inputs['Coat Weight'].default_value,
              'teile': inseln, 'hornhaut_eigen': inseln >= 4 or any(o.name.startswith('Hornhaut') for o in netze),
              'traenenrand': any('traene' in o.name.lower() for o in netze)}
    erg['augen'] = ae
    # Haar: Schalen erkennen — wie viele Flächen liegen deckungsgleich übereinander (gleiche UV-Zelle, versetzte Spalte)
    hh = {}
    for o in netze:
        if matname(o) != 'Haar': continue
        me2 = o.data; u = np.array([d.uv for d in me2.uv_layers.active.data])
        spalten = np.unique(np.floor(np.clip(u[:, 0], 0, 0.999) * 4)).size
        hh[o.name] = {'dreiecke': sum(len(p_.vertices) - 2 for p_ in me2.polygons), 'uv_spalten': int(spalten),
                      'art': 'schalen' if spalten >= 3 else 'kappe' if o.name.split('.')[0] in ('Haar_Kopf', 'Haar_Bart') else 'karten'}
    erg['haar'] = hh
    print('MESSUNG ' + json.dumps(erg, ensure_ascii=False))
    if len(ARGS) > 1:
        with open(ARGS[1], 'w') as fh: json.dump(erg, fh, ensure_ascii=False, indent=1)


main(ARGS[0])
