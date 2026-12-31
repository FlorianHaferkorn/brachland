"""D1663. Blender --background --factory-startup --python tools/schneiderei/hemd.py -- <ordner>"""
from __future__ import annotations

from collections import Counter
import json
from math import isfinite
from pathlib import Path
import sys
from time import monotonic
import traceback

HIER = Path(__file__).resolve().parent
if str(HIER) not in sys.path:
    sys.path.insert(0, str(HIER))
import figur
from figur import QUELLE  # Ordner und Maße der Figur (D1767)
FALL, WECHSEL, SETZEN = 14, 64, 28  # Setzung bei 30 Bildern/s
SCHWERKRAFT = 9.81  # m/s², Auftrag
HAUTABSTAND, STOFFABSTAND = .001, .001  # m, numerische Kontaktabstände
TOLERANZ = .000001  # 1 µm für die Rücklesung der Float32-Koordinaten


class Startfehler(ValueError):
    """Der Löser hat noch keinen gültigen Schritt geliefert."""


def pruefe_bild(bild: int, sprung: float, zur_ruhe: float) -> bool:
    """Bild 1 initialisiert den Cache. Nur echte Zeitschritte übernehmen."""
    endlich = isfinite(sprung) and isfinite(zur_ruhe)
    if bild == 1 and endlich and min(sprung, zur_ruhe) <= TOLERANZ:
        return False
    if bild == 1 or not endlich or sprung > .125:
        fehler = Startfehler if bild <= 2 else ValueError
        raise fehler(f'Bild {bild}, Sprung {sprung:.6f} m, Abstand zur Ruheform {zur_ruhe:.6f} m')
    return True


def log(text: str):
    zeile = f'{monotonic()-START:6.2f} s  {text}'
    print(zeile, file=PROTOKOLL, flush=True)
    print(zeile, flush=True)


def koerper_laden():
    bpy.ops.import_scene.gltf(filepath=str(QUELLE / 'koerper.glb'))
    haut, = [o for o in SZENE.objects if o.type == 'MESH']
    haut.hide_render = True
    formen = haut.data.shape_keys.key_blocks
    for j in range(WECHSEL+1):
        u = j/WECHSEL
        t = u*u*(3-2*u)  # aus der Ruhe, in die Ruhe
        for name, wert in (('Stand',t), ('Bogen',4*t*(1-t))):
            formen[name].value = wert
            formen[name].keyframe_insert('value', frame=FALL+j)
    SZENE.frame_set(1)
    haut.modifiers.new('Haut', 'COLLISION')
    # Zwischen Arm und Rumpf müssen zwei Stoffbahnen Platz finden.
    # Bei D1658 beanspruchte allein der Kontakt zur Haut beidseits je 5 mm.
    haut.collision.thickness_outer = HAUTABSTAND
    haut.collision.thickness_inner = .014
    haut.collision.cloth_friction = 5
    log(f'Haut, äußerer Kollisionsabstand {1000*haut.collision.thickness_outer:.2f} mm')
    return haut


def objekt(name, punkte, flaechen, doppelt, lose=()):
    netz = bpy.data.meshes.new(name)
    netz.from_pydata(punkte.tolist(), list(lose), flaechen.tolist())
    netz.update(calc_edges=True, calc_edges_loose=True)
    o = bpy.data.objects.new(name, netz)
    SZENE.collection.objects.link(o)
    if len(doppelt):
        gruppe = o.vertex_groups.new(name='Doppelt')
        gruppe.add(sorted(set(map(int,doppelt))), 1., 'REPLACE')
    return o


def lese(objekt):
    netz = objekt.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    p = np.empty(len(netz.vertices)*3, dtype=np.float32)
    netz.vertices.foreach_get('co', p)
    return p.reshape(-1,3).astype(float)


def abstand(a, b) -> float:
    if a.shape != b.shape:
        raise ValueError(f'Punktfeld geändert: {a.shape} statt {b.shape}')
    return float(np.max(np.linalg.norm(a-b, axis=1)))


def stoff(o, start, ruhe, masse, bilder, naehen):
    if ruhe is not None:
        # Absolute Schlüssel wie in kleidbau.py. Der Schnitt darf nur die
        # Ruhelängen liefern, nie als aktive Lage in die Kollision eingehen.
        basis = o.shape_key_add(name='Angelegt', from_mix=False)
        key = o.shape_key_add(name='Zuschnitt', from_mix=False)
        key.data.foreach_set('co', np.asarray(ruhe, dtype=np.float32).ravel())
        basis.interpolation = key.interpolation = 'KEY_LINEAR'
        formen = o.data.shape_keys
        formen.use_relative = False
        formen.eval_time = basis.frame
        o.active_shape_key_index = 0
        o.show_only_shape_key = False
    bpy.context.view_layer.update()
    fehler = abstand(lese(o), start)
    log(f'{o.name} vor Stoffmodifikator, Abweichung zur Anlegelage {fehler*1000:.5f} mm')
    if not isfinite(fehler) or fehler > TOLERANZ:
        raise Startfehler('Anlegelage vor Stoffmodifikator verändert')
    c = o.modifiers.new('Leinen', 'CLOTH')
    s, k = c.settings, c.collision_settings
    s.mass = masse / len(start)
    if abs(s.mass*len(start)-masse) > 1e-6:
        raise ValueError(f'Blender begrenzt die Punktmasse auf {s.mass} kg')
    if ruhe is not None:
        s.rest_shape_key = key
    # Blender-Kennwerte als Setzungen, ausgehend von kleidbau.py für Hemd.
    # Zug und Schub der Verbundlage verdoppelt, Biegung auf das Vierfache.
    s.quality = 8 if naehen else 12
    s.shrink_min = 0.
    if hasattr(s, 'shrink_max'):
        s.shrink_max = 0.
    s.tension_stiffness, s.tension_stiffness_max = 32, 64
    s.compression_stiffness, s.compression_stiffness_max = 12, 24
    s.shear_stiffness, s.shear_stiffness_max = 6, 12
    s.bending_stiffness, s.bending_stiffness_max = .45, 1.8
    s.vertex_group_bending = 'Doppelt'
    for eigenschaft in ('vertex_group_structural_stiffness', 'vertex_group_shear_stiffness'):
        if hasattr(s, eigenschaft):
            setattr(s, eigenschaft, 'Doppelt')
        else:
            log(f'Blender kennt {eigenschaft} nicht. Hier gilt die einfache Steifigkeit.')
    # Das Heften von D1658 schloss die Nähte. Erst beim Fallen weniger
    # dämpfen, damit Spannungen aus der Anlegelage abgebaut werden können.
    s.tension_damping = s.compression_damping = s.shear_damping = 6 if naehen else 1.5
    s.air_damping = .16 if naehen else .08
    s.use_sewing_springs = naehen
    if naehen:
        s.sewing_force_max = .35  # N je Heftfaden, Setzung
    k.use_collision = True
    k.use_self_collision = not naehen
    k.distance_min = STOFFABSTAND
    k.self_distance_min = 2*DICKE
    k.friction, k.self_friction = 5, 4
    k.collision_quality = 4 if naehen else 5
    c.point_cache.frame_start, c.point_cache.frame_end = 1, bilder
    c.point_cache.use_disk_cache = False
    log(f'{o.name}, {len(start)} Punkte, je {s.mass:.9f} kg, Nähkraftgrenze {s.sewing_force_max if naehen else 0:.6f} N')
    selbstkontakt = f'{1000*k.self_distance_min:.2f} mm' if k.use_self_collision else 'aus'
    log(f'{o.name}, {s.quality} Teilschritte, Stoffabstand {1000*k.distance_min:.2f} mm, '
        f'Selbstkontakt {selbstkontakt}')
    return c


def kanten(f):
    return np.concatenate([f[:,[0,1]], f[:,[1,2]], f[:,[2,0]]])


def dehnung(p, f, flach, schnitt, einzeln=False) -> str:
    a,b = kanten(f).T
    zug = np.linalg.norm(p[a]-p[b],axis=1)/np.linalg.norm(flach[a]-flach[b],axis=1)-1
    i = int(zug.argmax())
    teil = next(name for name, punkte in schnitt.teile.items() if a[i] in punkte)
    x,y = flach[a[i]]
    bericht = (f'Größte Dehnung {zug[i]:.2%} an Schnittkante {a[i]}–{b[i]} '
               f'({teil}, {1000*x:.1f}/{1000*y:.1f} mm), P95 {np.percentile(zug,95):.2%}')
    if einzeln:
        # Derselbe Bezug zum Flachschnitt in jeder Stufe, auch nach dem
        # Verschmelzen. Ein neues Maximum am Ärmel darf die Passe nicht verdecken.
        gebiet = np.empty(len(flach), dtype=int)
        for nr, punkte in enumerate(schnitt.teile.values()):
            gebiet[punkte] = nr
        zuordnung = gebiet[a]
        teile = []
        for nr, name in enumerate(schnitt.teile):
            werte = zug[zuordnung == nr]
            teile.append(f'{name} {np.percentile(werte,95):.1%}/{werte.max():.1%}')
        bericht += '. P95/Maximum je Teil in Prozent, ' + ', '.join(teile)
    return bericht


def vereinige(p, v):
    return np.stack([np.bincount(v, achse) for achse in p.T], axis=1)/np.bincount(v)[:,None]


def ruheform(p, v, f, flach, frist=float("inf"), *, glaettung=None):
    """Ein Punkt der geschlossenen Naht hat im Zuschnitt zwei Orte.
    Nur für Blenders Ruheform die Kantenlängen beider Seiten gemeinsam
    annähern. Die sichtbaren Punkte liefert ausschließlich der Stofflöser.
    """
    a,b = kanten(f).T
    soll = np.linalg.norm(flach[a]-flach[b],axis=1)
    a,b = v[a],v[b]
    grad = np.bincount(a)+np.bincount(b)

    def verteile(werte):
        return (np.bincount(a,werte)-np.bincount(b,werte))/grad

    # Gedämpfte Iteration auf den Kantenfehlern. Ohne den zweiten Term
    # erfüllt die Lösung auch durch scharfe Knicke im Abstand einzelner
    # Dreiecke die Sollmaße. Die diskrete Krümmung der Verschiebung deshalb
    # mitbestrafen. Alle Faktoren sind dimensionslose numerische Setzungen.
    q = p.copy()
    anfang = p[b]-p[a]
    schritt = np.zeros_like(p)
    for i in range(360):
        if i % 20 == 0 and monotonic() > frist:
            raise TimeoutError('Bildreserve während der Ruheform erreicht')
        gewicht = .35 if glaettung is None else glaettung(i/360)
        d = q[b]-q[a]
        fehler = 1-soll/np.maximum(np.linalg.norm(d,axis=1),1e-9)
        for j in range(3):
            kruemmung = verteile(d[:,j]-anfang[:,j])
            kraft = fehler*d[:,j] - gewicht*(kruemmung[b]-kruemmung[a])
            schritt[:,j] = .95*schritt[:,j]+.75*verteile(kraft)
        q += schritt
    fehler = abs(np.linalg.norm(q[b]-q[a],axis=1)/soll-1)
    if not np.all(np.isfinite(fehler)):
        raise ValueError('Ungültige Ruhelängen')
    log(f'Ruheform nach Verschmelzen, Restabweichung P95 {np.percentile(fehler,95):.2%}, '
        f'Maximum {fehler.max():.2%}')
    return q


def hautbaum(haut):
    netz = haut.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    welt = haut.matrix_world
    return BVHTree.FromPolygons([welt @ v.co for v in netz.vertices],
                               [tuple(f.vertices) for f in netz.polygons], all_triangles=True)


def abstaende(baum, p):
    luft, normalen = np.empty(len(p)), np.empty_like(p)
    for i, punkt in enumerate(p.tolist()):
        punkt = Vector(punkt)
        ort, normale, _, abstand = baum.find_nearest(punkt)
        luft[i] = -abstand if normale.dot(ort-punkt) > 0 else abstand
        normalen[i] = tuple(normale)
    return luft, normalen


def kontakt(haut, p):
    luft, _ = abstaende(hautbaum(haut), p)
    i = int(luft.argmin())
    tiefe = max(0., -luft[i])
    ort = ''
    if tiefe:
        x,y,z = p[i]*1000
        ort = f' an Punkt {i} (XYZ {x:.1f}/{y:.1f}/{z:.1f} mm)'
    log(f'Durchdringung nach nächster Hautnormalen, {int((luft<0).sum())} von {len(p)} Punkten innen, '
        f'maximal {1000*tiefe:.2f} mm{ort}')


def fertigstellen(s, stand):
    """Zustand vor und nach den statischen Nebenbedingungen getrennt melden."""
    from setzen import setzen
    from schnitt import SPITZENSTICHE

    p = stand['p']
    v, f = np.array(s.verbund()), np.array(s.flaechen)
    log('Blender-Fall vor Einlagen und Zugbegrenzung. '+dehnung(p[v], f, np.array(s.flach), s, True))
    kontakt(stand['haut'],p)
    baum = hautbaum(stand['haut'])

    def haut(punkte):
        return abstaende(baum,punkte)

    def hindernis(punkte, dreiecke):
        stoffbaum = BVHTree.FromPolygons(punkte.tolist(),dreiecke.tolist(),all_triangles=True)
        return lambda orte: abstaende(stoffbaum,orte)

    np.save(AUSGABE/'vor-setzen.npy',p)  # für Proben am Kragen ohne neuen Fall
    q = setzen(p,s,v,f,haut,hindernis,FRIST-105)
    luft = (haut(q[v[s.teile['Steg']]])[0]-DICKE)*1000
    log(f'Luft am Steg innen {luft.min():.2f} bis {luft.max():.2f} mm, '
        f'{np.count_nonzero((luft<5)|(luft>10))} Punkte außerhalb 5–10 mm')
    # Messung am fertigen Netz, in Frontansicht links bei kleinerem X.
    hals, bruch, rand = (q[v[s.wege[name]]] for name in ('Hals', 'Steg', 'Kragen'))
    links, rechts = sorted((0,-1), key=lambda i: rand[i,0])
    hub = (bruch-hals)*1000
    ausladung = np.linalg.norm(hub[:,:2],axis=1)
    winkel = np.degrees(np.arctan2(ausladung,hub[:,2]))
    log(f'Steg, Neigung der Sehne gegen die Senkrechte maximal {winkel.max():.2f}°, '
        f'{np.count_nonzero(winkel>10)} über 10°, Ausladung am Bruch maximal {ausladung.max():.2f} mm')
    log(f'Steghöhe hinten {hub[len(hub)//2,2]:.2f} mm, vorn links {hub[links,2]:.2f} mm, '
        f'vorn rechts {hub[rechts,2]:.2f} mm, Öffnung oben {1000*np.linalg.norm(bruch[0]-bruch[-1]):.2f} mm')
    deckung = 1000*(hals[:,2]-rand[:,2])
    unterlage = v[f[~np.isin(f[:,0], s.teile['Kragen'])]]
    ablage = hindernis(q,unterlage)
    abstand_spitzen = 1000*abs(ablage(rand[[links,rechts]])[0])
    log(f'Kragenspitzen über Z=0 links {1000*rand[links,2]:.2f} mm, rechts {1000*rand[rechts,2]:.2f} mm. '
        f'Abstand zur Stoffmittelfläche links {abstand_spitzen[0]:.2f} mm, rechts {abstand_spitzen[1]:.2f} mm')
    log(f'Überdeckung der Ansatznaht senkrecht {deckung.min():.2f} bis {deckung.max():.2f} mm '
        f'einschließlich Spitzen, {np.count_nonzero(deckung<5)} Marken unter 5 mm')
    rundum = deckung[SPITZENSTICHE:-SPITZENSTICHE]
    log(f'Nahtdeckung ohne die verlängerten Spitzen {rundum.min():.2f} bis {rundum.max():.2f} mm, '
        f'{np.count_nonzero(rundum<5)} Marken unter 5 mm, {np.count_nonzero(rundum>10)} über 10 mm')
    for name in ('Steg', 'Kragen'):
        rand = q[v[s.wege[name]]]
        # Sehnenabweichung je Stich, einschließlich räumlicher Halsrundung.
        pfeil = .5*np.linalg.norm(np.diff(rand,n=2,axis=0),axis=1)
        log(f'{name}, Höhenunterschied der Enden {1000*abs(rand[0,2]-rand[-1,2]):.2f} mm, '
            f'größter Abstand zur Mitte der Nachbarstiche {1000*pfeil.max():.2f} mm')
    for z in ('+', '-'):
        rand = q[v[s.wege['Schlitz'+z]]]
        ring = q[v[s.wege['Ansatz'+z]]]
        umfang = np.linalg.norm(np.diff(ring,axis=0),axis=1).sum()
        log(f'Schlitz{z} vor Besatz höchstens {1000*abstand(rand, rand[::-1]):.2f} mm weit, '
            f'Umfang am Ansatz {1000*umfang:.2f} mm')
    stand['p'] = q


def stufe(nummer, name, s, stand):
    v = np.array(s.verbund()) if stand['verbunden'] else np.arange(len(s.lage))
    f = np.array(s.flaechen)
    p = stand['p']
    bericht = dehnung(p[v], f, np.array(s.flach), s, einzeln=nummer in (1,4,5,6))
    log(f'Stufe {nummer} {name}, {len(p)} Punkte. {bericht}')
    atelier.zwischenbild(AUSGABE, nummer, p, v[f], log)
    if nummer in (4, 5):
        try:
            kontakt(stand['haut'], p)
        except Exception:
            log(traceback.format_exc())


def durchgang(s, stand: dict, f, doppelt, ruhe, masse: float, stiche=()):
    """Das Startbild bleibt getrennt vom ersten berechneten Stoffzustand."""
    naehen = bool(stiche)
    anzahl = 5 if naehen else FALL+WECHSEL+SETZEN
    stufen = {anzahl: (2, 'geheftet')} if naehen else {
        FALL: (4, 'Fall in A'), FALL+WECHSEL: (5, 'Arme unten'), anzahl: (6, 'Setzen')}
    SZENE.gravity = (0,0,0 if naehen else -SCHWERKRAFT)
    SZENE.frame_set(1)
    p = stand['p']
    o = objekt('Heften' if naehen else 'Fall', p, f, doppelt, stiche)
    try:
        if naehen:
            a,b = np.array(stiche).T
            lose = sum(e.is_loose for e in o.data.edges)
            if lose != len(stiche):
                raise ValueError(f'Blender-Netz hat {lose} lose Kanten für {len(stiche)} Stiche')
        stoff(o, p, ruhe, masse, anzahl, naehen)
        for j in range(1, anzahl+1):
            if monotonic() > FRIST-123:
                raise TimeoutError(f'Bildreserve erreicht bei {o.name} {j}/{anzahl}')
            SZENE.frame_set(j)
            neu = lese(o)
            sprung = abstand(neu, p)
            zur_ruhe = abstand(neu, ruhe) if ruhe is not None else sprung
            if j <= 2:
                log(f'{o.name} Bild {j}, Abstand zum vorigen Stand {1000*sprung:.3f} mm, '
                    f'zur Ruheform {1000*zur_ruhe:.3f} mm')
            if not pruefe_bild(j, sprung, zur_ruhe):
                continue
            if naehen:
                spalt = np.linalg.norm(neu[a]-neu[b],axis=1)
                groesster = float(spalt.max())
                log(f'Heften Bild {j}, {int((spalt>.003).sum())} Stiche über 3 mm offen, '
                    f'Maximum {groesster*1000:.2f} mm')
                if groesster > .018:
                    fehler = Startfehler if j == 2 else ValueError
                    raise fehler('Heftnaht klafft um mehr als drei Kantenlängen')
            p = neu
            stand.update(p=p, bild=j)
            if j in stufen:
                if stufen[j][0] == 6:
                    try:
                        fertigstellen(s,stand)
                    except Exception:
                        log('Letzter Blender-Stand ohne zusätzliche Einlagenrechnung.\n'+traceback.format_exc())
                stufe(*stufen[j], s, stand)
            if not naehen and (j in (anzahl,FALL,FALL+WECHSEL) or j%5 == 0):
                log(f'{o.name} Bild {j}/{anzahl}, größte Ortsänderung {1000*sprung:.2f} mm')
    finally:
        bpy.data.objects.remove(o, do_unlink=True)


def anprobe(s: Schnitt, stand: dict):
    stand['haut'] = koerper_laden()
    flach = np.array(s.flach)
    f = np.array(s.flaechen)
    v = np.array(s.verbund())
    masse = GEWICHT*s.flaeche()
    if len(flach) > 120_000:
        raise ValueError('Punktgrenze überschritten')
    log(f'{len(flach)} Stoffpunkte, {len(f)} Dreiecke, {s.flaeche():.4f} m² einschließlich '
        f'Verstärkungen, {masse:.5f} kg bei {GEWICHT} kg/m². Masse auf Stoffpunkte gemittelt.')
    lage,stiche = s.heften()
    p = np.array(lage)
    for n in s.naehte:
        abweichung = s.mass(n.rechts)/s.mass(n.links)-1
        if not (.01 <= abweichung <= .04 if n.kugel else abs(abweichung) <= .02):
            raise ValueError(f'{n.name} Länge um {abweichung:.1%} verschieden')
    stand['p'] = p
    if figur.name() != 'foerster':
        # D1767: Die Nähte liegen schon aufeinander, das Heften entfällt.
        baum = hautbaum(stand['haut'])
        q, zug = anlegen.anlegen(vereinige(p,v), v, f, flach, lambda o: abstaende(baum,o), .006, monotonic()+60)
        log(f'Auf Schnittlänge angelegt, Dehnung P95 {np.percentile(zug,95):.2%}, Maximum {zug.max():.2%}')
        stand['p'] = p = q[v]
    stufe(1, 'angelegt', s, stand)
    log(f'{len(stiche)} lose Nähkanten, Heften ohne Schwerkraft auf dem Nähtisch')
    try:
        if figur.name() == 'foerster':
            durchgang(s, stand, f, s.doppelt, np.column_stack((flach,np.zeros(len(flach)))), masse, stiche)
    except Startfehler as fehler:
        # Kein verwertbarer Schritt mit flacher Ruheform. Nur für diese kurze
        # Montage die Anlegelage als unbelastet behandeln. Beim Fall gelten
        # wieder die Kantenlängen des Zuschnitts.
        log(f'{fehler}. Wiederhole Heften mit räumlicher Anlegelage als Ruheform.')
        durchgang(s, stand, f, s.doppelt, None, masse, stiche)

    p = vereinige(stand['p'],v)
    stand.update(p=p, verbunden=True, bild=1)
    stufe(3, 'verschmolzen', s, stand)
    ruhe = ruheform(p,v,f,flach,FRIST-123)
    log('Fall mit 9,81 m/s², danach Arme absenken und setzen lassen')
    durchgang(s, stand, v[f], v[list(s.doppelt)], ruhe, masse)


def bruchnormalen(netz, s, v):
    """Am gebügelten Bruch zeigen die Normalen der Lagen gegeneinander.

    Über den Umschlag hinweg gemittelt verdunkeln sie die Außenseite bis
    zur nächsten Masche. Die Naht selbst bleibt geometrisch verbunden.
    """
    steg = s.wege['Steg']
    paare = np.array([*s.bruchkanten(), *zip(steg,steg[1:])])
    kanten = np.empty(2*len(netz.edges), dtype=np.int32)
    netz.edges.foreach_get('vertices', kanten)

    def schluessel(paar):
        a,b = np.sort(paar.astype(np.int64),axis=1).T
        return a*len(netz.vertices)+b

    bruch = np.isin(schluessel(kanten.reshape(-1,2)),schluessel(v[paare]))
    for i in np.flatnonzero(bruch):
        netz.edges[int(i)].use_edge_sharp = True


def abschliessen(s, stand):
    SZENE.frame_set(stand['bild'])
    log(f"Ausgabe {'verbunden' if stand['verbunden'] else 'unverbunden'}, Bild {stand['bild']}")
    p = stand['p']
    v = np.array(s.verbund()) if stand['verbunden'] else np.arange(len(s.lage))
    f = np.array(s.flaechen)
    o = objekt('Hemd',p,v[f],v[list(s.doppelt)])
    teile = [o]
    try:
        # UV je Flächenecke. An einer verschmolzenen Naht bleiben beide
        # Fadenrichtungen und beide Orte im flachen Schnitt erhalten.
        uv = np.array(s.flach, dtype=np.float32)[f].ravel()
        o.data.uv_layers.new(name='Schnitt').data.foreach_set('uv',uv)
        o.data.polygons.foreach_set('use_smooth',np.ones(len(f),dtype=bool))
        if stand['verbunden']:
            try:
                bruchnormalen(o.data, s, v)
            except Exception:
                log('Bruch mit gemittelten Normalen.\n'+traceback.format_exc())
        o.data.update()
        dicke = o.modifiers.new('Stoffdicke','SOLIDIFY')
        dicke.thickness = 2*DICKE
        dicke.offset = 0
        dicke.vertex_group = 'Doppelt'
        dicke.thickness_vertex_group = .5
        # Eine geschlossene Naht braucht auf jeder Seite eine Stofffläche.
        belegung = Counter((int(a),int(b)) for a,b in kanten(v[f]))
        offen = []
        for n in s.naehte:
            pfad = v[n.links]
            if np.any(pfad != v[n.rechts]) or any(
                    belegung[i,j] != 1 or belegung[j,i] != 1 for i,j in zip(pfad,pfad[1:])):
                offen.append(n.name)
        log(f'Offene Nähte {len(offen)} {offen}. {dehnung(p[v], f, np.array(s.flach), s)}')
        if stand['haut'] is not None:
            kontakt(stand['haut'],p)
    except Exception:
        log(traceback.format_exc())
    if stand['verbunden']:
        try:
            import besatz
            teile.extend(besatz.anfertigen(o,{name:v[spur].tolist() for name,spur in s.wege.items()},log))
        except Exception:
            log(traceback.format_exc())
    kragenmitte = Vector(p[v[s.teile['Kragen']]].mean(axis=0))
    atelier.ausgabe(AUSGABE,teile,stand['haut'],log,FRIST,kragenmitte)


def hauptlauf():
    log(f'Blender {bpy.app.version_string}, D1663, nur Hemd')
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete()
    SZENE.render.fps = 30
    SZENE.render.fps_base = 1.
    SZENE.frame_end = FALL+WECHSEL+SETZEN
    SZENE.render.use_persistent_data = False
    SZENE.use_gravity = True
    try:
        masse = json.loads((QUELLE/'masse.json').read_text(encoding='utf-8'))
        s = zuschnitt(masse)
    except Exception:
        log('Keine gültigen Körpermaße. Nur Schnittansicht mit A-Maßen vom 27.12.2026.\n'
            + traceback.format_exc())
        s = zuschnitt(dict(brustumfang=.9726863, schulter=(.184,.050061,1.427673),
                           ellenbogen=(.399632,.050061,1.212041), handgelenk=(.600132,.050061,1.011540)))
        abschliessen(s, dict(p=np.array(s.lage), verbunden=False, bild=1, haut=None))
        return
    stand = dict(p=np.array(s.lage), verbunden=False, bild=1, haut=None)
    try:
        anprobe(s,stand)
    except Exception:
        log('Abbruch, gebe letzten gültigen Stand aus.\n'+traceback.format_exc())
    abschliessen(s,stand)


def werkstatt(start, protokoll):
    """Gemeinsame Blender-Helfer erst beim Aufruf im Atelier laden."""
    global bpy, np, Vector, BVHTree, atelier, DICKE, GEWICHT, Schnitt, zuschnitt
    global SZENE, START, PROTOKOLL, anlegen
    import anlegen
    START, PROTOKOLL = start, protokoll
    import bpy
    import numpy as np
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree

    import atelier
    from schnitt import DICKE, GEWICHT, Schnitt, zuschnitt

    SZENE = bpy.context.scene


if __name__ == '__main__':
    # Die Bildprüfung läuft auch in den Schnittprüfungen ohne Blender.
    START = monotonic()
    FRIST = START + 470  # 10 s Reserve für Start und Ende des Prozesses
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(HIER))
    AUSGABE = Path(sys.argv[sys.argv.index('--')+1]).resolve()
    AUSGABE.mkdir(parents=True, exist_ok=True)

    PROTOKOLL = (AUSGABE / 'log.txt').open('w', encoding='utf-8')
    try:
        werkstatt(START, PROTOKOLL)
        hauptlauf()
    except Exception:
        log(traceback.format_exc())
        raise
    finally:
        log('Lauf beendet')
        PROTOKOLL.close()
