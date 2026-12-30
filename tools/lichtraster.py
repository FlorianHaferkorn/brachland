"""D1753. Licht liegt im Spiel an den Ecken eines Netzes. An den Fächern um eine Bruchstelle sind Dreiecke bis
4,4 m lang und wenige Zentimeter breit: Zwischen fernen Ecken entstehen daraus helle und dunkle Strahlen.
Hier schneiden gerade Ebenen das Netz vor dem Lichtbacken in ein Raster. Umriss, Flächen und Bildkoordinaten bleiben.
An scharfen Kanten bekommt danach jede Seite eigene Ecken. Sonst mittelt der Export die helle Wand mit der dunklen
Leibung, und um jede Öffnung liegt ein zu dunkler Rand."""
import bmesh, math

def dreiecke(me):
    return sum(len(p.vertices)-2 for p in me.polygons)

def flaeche(me):
    return sum(p.area for p in me.polygons)

def raste(o, weite):
    """Gibt die Zahl der zusätzlichen Dreiecke zurück."""
    if not weite > .02: raise ValueError(f'Lichtraster zu fein: {weite}')
    me = o.data
    vorher, gross = dreiecke(me), flaeche(me)
    bm = bmesh.new()
    bm.from_mesh(me)
    for achse in range(3):
        werte = [v.co[achse] for v in bm.verts]
        lo, hi = min(werte), max(werte)
        schritte = math.ceil((hi-lo)/weite)
        normale = [0.,0.,0.]; normale[achse] = 1.
        for i in range(1,schritte):
            ort = [0.,0.,0.]; ort[achse] = lo+(hi-lo)*i/schritte
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], dist=1e-5, plane_co=ort, plane_no=normale)
    scharf = [k for k in bm.edges if len(k.link_faces) != 2 or k.calc_face_angle(math.pi) > math.radians(45)]
    bmesh.ops.split_edges(bm, edges=scharf)
    bm.to_mesh(me)
    bm.free()
    me.update()
    if abs(flaeche(me)-gross) > 1e-4*gross: raise ValueError(f'Lichtraster verändert die Fläche an {o.name}')
    return dreiecke(me)-vorher
