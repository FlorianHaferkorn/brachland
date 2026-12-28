"""D1720 · Gemeinsame Cycles-Stoffe. UV in Metern, V längs der Holzfaser.

CC0-Nachweise in assets/HERKUNFT.md. D373 liefert die Idee der Regenprojektion
und der getrennten Faser- und Weltkoordinaten. Das Relief verändert keine Maße.
Farbwerte (linear), Alterung, Glanz, Texturdichten und Reliefstärken sind
optische Setzungen. Längen in m, Rauschfrequenzen in 1/m.
"""
from pathlib import Path
from typing import Any, Callable

import bpy

ORDNER = Path(__file__).resolve().parents[2] / "public" / "material"
HOLZ = ("holz", "frisch", "brett", "hirn", "spaltholz", "laden", "daube")
MINERAL = {
    # Dateistamm, Kachelbreite, Tönung der Albedo, Stärke der Tangentennormale
    "nagelfluh": ("biberstein", .74, (1, .9, .8), 1.25),
    "bruchstein": ("haus8/mauer", 1, (1,1,1), 1.0),
    "fuge": ("haus8/mauer", 1, (1,1,1), 1.0),
    "feldstein": ("fels", 3, (.86, .8, .68), 1.12),
}
METALL = {
    # Grundton, Metallanteil, Rauheit
    "rost": ((.116, .053, .025), .42, .69),
    "schliff": ((.42, .4, .37), .88, .31),
    "zink": ((.32, .35, .36), .7, .49),
    "eisen": ((.074, .06, .048), .76, .52),
}


class Graph:
    """Knoten über ihre Ein- und Ausgänge verbinden, unabhängig vom Vorgabebaum."""

    def __init__(self, name: str, karten: dict):
        self.karten = karten
        self.material = bpy.data.materials.new(name)
        if self.material.node_tree is None:
            self.material.use_nodes = True
        self.baum = self.material.node_tree
        self.baum.nodes.clear()
        self.ort = self.neu("NewGeometry").outputs["Position"]
        self.x, self.y, self.z = self.neu("SeparateXYZ", self.ort).outputs
        self.uv = self.neu("TexCoord").outputs["UV"]
        self.los = self.neu("ObjectInfo").outputs["Random"]

    def neu(self, typ: str, *werte: Any, **eingang: Any) -> Any:
        knoten = self.baum.nodes.new("ShaderNode" + typ)
        for platz, wert in [*enumerate(werte), *eingang.items()]:
            if wert is None:
                continue
            ziel = knoten.inputs[platz]
            if hasattr(wert, "is_output"):
                self.baum.links.new(wert, ziel)
            elif isinstance(wert, tuple) and ziel.type == "RGBA":
                ziel.default_value = (*wert, 1)
            else:
                ziel.default_value = wert
        return knoten

    def bild(self, name: str, uv: Any, daten: bool = False) -> Any:
        if name not in self.karten:
            pfad = ORDNER / (name + ".webp")
            if not pfad.is_file():
                raise FileNotFoundError(f"Lokaler Scan fehlt: {pfad}")
            bild = bpy.data.images.load(str(pfad), check_existing=True)
            if min(bild.size) <= 0:
                raise RuntimeError(f"Blender kann WebP nicht lesen: {pfad}")
            # Auch bei der Albedo tragen mehrere Alphakanäle Höhenwerte.
            bild.alpha_mode = "CHANNEL_PACKED"
            if daten:
                bild.colorspace_settings.name = "Non-Color"
            self.karten[name] = bild
        knoten = self.neu("TexImage", Vector=uv)
        knoten.image = self.karten[name]
        return knoten.outputs["Color"]

    def rechne(self, art: str, a: Any, b: Any = None) -> Any:
        knoten = self.neu("Math", a, b)
        knoten.operation = art
        return knoten.outputs[0]

    def mische(self, anteil: Any, a: Any, b: Any, art: str = "MIX") -> Any:
        # Wie D373, Blender 4/5: Float-Faktor und das RGBA-Paar des Mix-Knotens.
        k = self.neu("Mix")
        k.data_type = "RGBA"
        k.blend_type = art
        for quelle, ziel in ((anteil, k.inputs[0]), (a, k.inputs[6]), (b, k.inputs[7])):
            if hasattr(quelle, "is_output"):
                self.baum.links.new(quelle, ziel)
            else:
                ziel.default_value = (*quelle, 1) if isinstance(quelle, tuple) else quelle
        return k.outputs[2]

    def rampe(self, wert: Any, a: float, b: float, c: float = 0, d: float = 1) -> Any:
        k = self.neu("MapRange", wert, a, b, c, d)
        k.clamp = True
        return k.outputs[0]

    def skala(self, v: Any, xyz: tuple, versatz: Any = None) -> Any:
        return self.neu("Mapping", Vector=v, Scale=xyz, Location=versatz).outputs[0]

    def wolke(self, v: Any, dichte: float, detail: float = 3) -> Any:
        return self.neu("TexNoise", Vector=v, Scale=dichte, Detail=detail).outputs["Fac"]

    def fertig(self, farbe: Any, rau: Any, normal: Any = None, metall: float = 0,
               fase: float = 0) -> None:
        if fase:
            # Kleine Kanten zusätzlich in der Beleuchtung runden. Keine Unterteilung.
            k = self.neu("Bevel", Radius=fase, Normal=normal)
            k.samples = 2
            normal = k.outputs["Normal"]
        bsdf = self.neu("BsdfPrincipled", **{"Base Color": farbe, "Metallic": metall,
                                            "Roughness": rau, "Normal": normal})
        self.neu("OutputMaterial", Surface=bsdf.outputs[0])


def putz(g: Graph, b: dict, name_stoff: str) -> None:
    """Dieselbe Feld-UV und Höhenwahl wie hausoberflaeche.ts, ohne Ortsraster."""
    r, o, f = g.rechne, b["oberflaechen"], b["fenster"]
    v, w = o["verteilung"], b["breite"]/2

    def abfall(d: Any, meter: float) -> Any:
        k = g.neu("MapRange",d,0,meter,1,0)
        k.interpolation_type = "SMOOTHSTEP"
        return k.outputs[0]

    def bank(achse: Any, mitten: list) -> tuple:
        rand = 100
        kante = 100
        for x in mitten:
            a = r("SUBTRACT",r("ABSOLUTE",r("SUBTRACT",achse,x)),f["breite"]/2)
            rand = r("MINIMUM",rand,a)
            kante = r("MINIMUM",kante,r("ABSOLUTE",a))
        fall = r("SUBTRACT",f["bruestung"],g.z)
        unter = r("GREATER_THAN",fall,0)
        return (r("MULTIPLY",unter,r("MULTIPLY",abfall(rand,v["bankM"]/2),abfall(fall,v["bankM"]))),
                r("MULTIPLY",unter,r("MULTIPLY",abfall(kante,.135),abfall(fall,.83))))

    dx = r("MINIMUM",g.x,r("SUBTRACT",b["laenge"],g.x))
    dy = r("SUBTRACT",w,r("ABSOLUTE",g.y))
    giebel = r("LESS_THAN",dx,dy)
    sued = r("MULTIPLY",r("SUBTRACT",1,giebel),r("LESS_THAN",g.y,0))
    west = r("MULTIPLY",giebel,r("LESS_THAN",g.x,b["laenge"]/2))
    nord = r("MULTIPLY",r("SUBTRACT",1,giebel),r("GREATER_THAN",g.y,0))
    vorne = bank(g.x,[x for x in b["raster"] if x!=b["tuer"]["x"]])
    seite = bank(g.y,[0])
    def waehle(a: Any, c: Any) -> Any:
        return r("ADD",r("MULTIPLY",sued,a),r("MULTIPLY",west,c))
    lauf = waehle(vorne[1],seite[1])
    rohr = waehle(abfall(r("ABSOLUTE",r("SUBTRACT",g.x,b["rinne"]["x"])),v["rohrM"]),
                  abfall(r("ADD",w,g.y),v["rohrM"]))
    ecke = abfall(r("MAXIMUM",dx,dy),v["eckeM"])
    sockel = abfall(g.z,v["sockelM"])
    moos = r("MAXIMUM",sockel,r("MULTIPLY",nord,v["nord"]))
    gewicht = r("MAXIMUM",r("MAXIMUM",ecke,rohr),r("MAXIMUM",sockel,waehle(vorne[0],seite[0])))
    lage = r("MULTIPLY",g.rampe(gewicht,0,1,v["grund"]-.5,.5),v["hebung"])
    uv = [g.skala(g.uv,(1/m,)*3) for m in (1.80,1.85)]
    farben, normalen = [], []
    for name,p in zip(("kalk","bruch"),uv):
        scan = g.bild("haus6/"+name+"-farbe",p)
        n = g.bild("haus6/"+name+"-relief",p,True)
        sat = o["saettigung"][name]
        if name=="kalk":
            sat = g.rampe(moos,0,1,sat,1)
            _,gruen,blau = g.neu("SeparateXYZ",scan).outputs
            quote = r("DIVIDE",blau,r("MAXIMUM",.001,gruen))
            bewuchs = r("MULTIPLY",moos,abfall(r("SUBTRACT",quote,.48),.24))
            lage = r("SUBTRACT",lage,r("MULTIPLY",bewuchs,v["hebung"]))
        ton = g.mische(sat,g.neu("RGBToBW",scan).outputs[0],scan)
        farben.append(g.mische(1,ton,tuple(o[name]),"MULTIPLY"))
        normalen.append(n)
    h0,h1 = [n.node.outputs["Alpha"] for n in normalen]
    delta = r("SUBTRACT",r("ADD",h1,lage),h0)
    grenze = g.neu("MapRange",delta,-v["uebergang"],v["uebergang"],0,1)
    grenze.interpolation_type = "SMOOTHSTEP"
    anteil = grenze.outputs[0]
    if b['spiel'].get('runde')==2:
        anteil = float(name_stoff in ('unterputz','grobschnitt'))
    ton = g.mische(anteil,*farben)
    if name_stoff=='bruchkante':
        ton = g.mische(.66,ton,(.69,.61,.48))
    ton = g.mische(lauf,ton,(.88,)*3,"MULTIPLY")
    ton = g.mische(sockel,ton,(.76,)*3,"MULTIPLY")
    n = g.neu("NormalMap",Strength=1,Color=g.mische(anteil,*normalen))
    g.fertig(ton,g.rampe(sockel,0,1,.89,.65),n.outputs["Normal"])


def mineral(g: Graph, name: str, b: dict) -> None:
    stamm, meter, ton, staerke = MINERAL[name]
    uv = g.skala(g.uv, (1 / meter,) * 3)
    scan = g.bild(stamm + "-farbe", uv)
    if name in ("bruchstein","fuge"):
        relief = g.bild(stamm + "-relief", uv, True)
        rau = g.rampe(relief.node.outputs["Alpha"],0,1,.98,.89)
        n = g.neu("NormalMap", Strength=staerke, Color=relief).outputs["Normal"]
        g.fertig(scan,rau,n)
        return
    relief = g.bild(stamm + "-normal", uv, True)
    n = g.neu("NormalMap", Strength=staerke, Color=relief).outputs["Normal"]
    grund = g.mische(1, scan, ton, "MULTIPLY")
    grund = g.mische(.84,grund,g.neu("RGBToBW",grund).outputs[0])
    grund = g.mische(1,grund,(1.13,1.02,.87),"MULTIPLY")
    g.fertig(g.mische(.42,grund,(.184,.157,.125)),.88,n,fase=.0025)


def holz(g: Graph, name: str, b: dict) -> None:
    """Objektindex und Stücknummer wie spiel.flaechenteile, V in m."""
    r,o = g.rechne,b["oberflaechen"]
    schnitt = g.neu("UVMap")
    schnitt.uv_map = "Brett"
    u,v,_ = g.neu("SeparateXYZ",schnitt.outputs[0]).outputs
    nr = g.neu("ObjectInfo").outputs["Object Index"]
    nummer = r("FLOOR",u)
    los = r("ADD",r("MULTIPLY",nr,157),r("MULTIPLY",nummer,71))
    los = r("MODULO",r("ADD",los,b["saat"]),256)
    braun = name in ("holz","hirn","spaltholz")
    basis = 4 if name=="laden" else 2 if braun else 0
    spalte = r("ADD",basis,r("GREATER_THAN",los,127.5))
    quer = g.rampe(r("FRACT",u),.001,.999,.015625,.984375)
    x = r("DIVIDE",r("ADD",spalte,quer),6)
    y = r("ADD",r("DIVIDE",v,1.80 if braun else 1.50),r("DIVIDE",los,255))
    uv = g.neu("CombineXYZ",x,y,0).outputs[0]
    farbe = g.bild("haus6/holz-farbe",uv)
    relief = g.bild("haus6/holz-relief",uv,True)
    if name=="laden":
        farbe = g.mische(.48,g.neu("RGBToBW",farbe).outputs[0],farbe)
    if braun:
        farbe = g.mische(o["saettigung"]["braun"],g.neu("RGBToBW",farbe).outputs[0],farbe)
    ton = {"laden":"gruen","frisch":"frisch","daube":"daube"}.get(name,"braun" if braun else "grau")
    grund = g.mische(1,farbe,tuple(o[ton]),"MULTIPLY")
    if name=="brett":
        # Wie hausattribute im Spiel. Nur die in der Laibung liegenden
        # Rahmen und Sprossen bekommen den helleren Holzton von Runde 5a.
        f = b["fenster"]
        rand = r("MINIMUM",r("MINIMUM",g.x,r("SUBTRACT",b["laenge"],g.x)),
                 r("SUBTRACT",b["breite"]/2,r("ABSOLUTE",g.y)))
        innen = r("GREATER_THAN",rand,f["ruecksprung"]-.001)
        aussen = r("LESS_THAN",rand,f["ruecksprung"]+f["tiefe"]+.001)
        rahmen = r("MULTIPLY",innen,aussen)
        grund = g.mische(rahmen,grund,(1.62,)*3,"MULTIPLY")
    normal = g.neu("NormalMap",Strength=1,Color=relief)
    normal.uv_map = "Brett"
    g.fertig(grund,relief.node.outputs["Alpha"],normal.outputs["Normal"],fase=.003)


def stoff(g: Graph, name: str, b: dict) -> None:
    if name in HOLZ:
        holz(g, name, b)
    elif name in ("putz","kalk","unterputz","bruchkante","grobschnitt"):
        putz(g,b,name)
    elif name in MINERAL:
        mineral(g, name, b)
    elif name in METALL:
        ton, anteil, rau = METALL[name]
        scan = g.bild("dorf-1684-corrugated_iron_02-Diffuse", g.skala(g.uv, (.51, .51, 1)))
        patina = g.rampe(g.wolke(g.ort, 13, 4), .28, .75, .14, .75)
        farbe = g.mische(patina,ton,scan,"MULTIPLY")
        if name in ("rost","zink"):
            oxid = g.rampe(g.wolke(g.ort,34,4),.42,.65)
            farbe = g.mische(oxid,farbe,(.037,.028,.021) if name == "rost" else (.20,.145,.093))
        relief = g.neu("Bump", Height=patina, Strength=.55, Distance=.001)
        g.fertig(farbe, rau, relief.outputs["Normal"], anteil, fase=.0009)
    elif name == "efeu":
        # Grün, einzelne rötliche Altblätter. Partieller Lichtdurchgang
        # an der dünnen Blattfläche wie bei den D373-Spreiten.
        ton = g.wolke(g.ort,5,3)
        gruen = g.mische(g.rampe(ton,.32,.65),(.024,.043,.009),(.14,.16,.026))
        farbe = g.mische(g.rampe(ton,.61,.7),gruen,(.197,.038,.019))
        haut = g.neu("BsdfPrincipled",**{"Base Color":farbe,"Roughness":.56})
        durch = g.neu("BsdfTranslucent",Color=farbe)
        g.neu("OutputMaterial",Surface=g.neu("MixShader",.19,haut.outputs[0],durch.outputs[0]).outputs[0])
    elif name == "glas":
        # Zwei Grenzflächen pro Scheibe. IOR 1,52 als Setzung für Fensterglas.
        staub = g.rampe(g.wolke(g.ort,16),.54,.73,.011,.16)
        welle = g.neu("Bump",Height=g.wolke(g.ort,6),Strength=.52,Distance=.002)
        glas = g.neu("BsdfGlass",Color=(.95,.968,.965),Roughness=staub,IOR=1.52,
                     Normal=welle.outputs[0])
        # Schattenstrahlen näherungsweise gerade durch das parallele Glas.
        durch = g.neu("BsdfTransparent", Color=(.91,.924,.92))
        licht = g.neu("LightPath").outputs["Is Shadow Ray"]
        ausgabe = g.neu("MixShader",licht,glas.outputs[0],durch.outputs[0])
        g.neu("OutputMaterial",Surface=ausgabe.outputs[0])
    elif name == "horn":
        # Vorhandenes Wandstück aus Runde 2, matte Oberfläche ohne Holzringe.
        ton = g.wolke(g.ort,12,4)
        g.fertig(g.mische(ton,(.031,.017,.007),(.19,.109,.052)),.68,fase=.001)
    elif name == "rinde":
        uv = g.skala(g.uv,(.5,.5,1))
        farbe = g.bild("rinde-fichte-farbe",uv)
        relief = g.bild("rinde-fichte-normal",uv,True)
        n = g.neu("NormalMap",Strength=1.22,Color=relief)
        g.fertig(farbe,.92,n.outputs[0],fase=.004)
    elif name == "wiese":
        # Eine Fläche. Verdichtung und eingetretener Kies am Haus.
        r = g.rechne
        abstand = r("MAXIMUM",r("SUBTRACT",r("ABSOLUTE",g.y),b["breite"]/2),
                    r("MAXIMUM",r("MULTIPLY",g.x,-1),r("SUBTRACT",g.x,b["laenge"])))
        rand = r("ADD",abstand,g.wolke(g.ort,3,5))
        tritt = g.rampe(rand,.92,1.65,1,0)
        uv = g.skala(g.ort,(.5,.5,1))
        farbe = g.mische(tritt,g.bild("dorf11/leafy_grass-diff",uv),g.bild("hof-kies-farbe",uv))
        relief = g.mische(tritt,g.bild("dorf11/leafy_grass-nor",uv,True),
                         g.bild("hof-kies-normal",uv,True))
        n = g.neu("NormalMap",Strength=1.16,Color=relief)
        g.fertig(g.mische(1,farbe,(.76,.695,.51),"MULTIPLY"),.9,n.outputs[0])
    elif name == "moos":
        polster = g.wolke(g.ort,53,4)
        gruen = g.mische(polster,(.022,.031,.004),(.158,.159,.024))
        relief = g.neu("Bump",Height=polster,Strength=.9,Distance=.006)
        g.fertig(gruen,.94,relief.outputs[0])
    elif name in ("ziegel","ersatzton"):
        # Die Bewitterung folgt dem Wasser über mehrere Pfannen hinweg.
        # Die Flickstelle ist gebrannter Ton, der Falz bleibt Teil der Pfanne.
        r = g.rechne
        korn = g.wolke(g.ort,24,4)
        scan = g.bild("dorf-1684-roof_tiles_14-Diffuse",g.skala(g.uv,(.28,.28,1),g.los))
        ton = g.mische(g.los,(.076,.046,.032),(.24,.127,.069))
        if name == "ersatzton":
            ton = g.mische(g.los,(.158,.085,.043),(.268,.141,.069))
        grund = g.mische(.59,ton,scan,"MULTIPLY")
        rand = g.rampe(r("ABSOLUTE",g.y),b["breite"]/2,b["breite"]/2+b["ueberstand"],0,.135)
        fleck = r("ADD",g.wolke(g.skala(g.ort,(1.6,3,2)),1,5),rand)
        nord = g.rampe(g.y,0,b["breite"]/3,0,.105)
        bewuchs = g.rampe(r("ADD",r("ADD",fleck,nord),r("MULTIPLY",korn,.23)),.78,.86)
        moos = g.mische(korn,(.023,.032,.006),(.149,.135,.021))
        hoehe = r("ADD",r("MULTIPLY",korn,.33),bewuchs)
        n = g.neu("Bump",Height=hoehe,Strength=.79,Distance=.009)
        g.fertig(g.mische(bewuchs,grund,moos),.85,n.outputs[0],fase=.0016)
    elif name in ("stoff","borte","leinen"):
        wolle = g.wolke(g.ort,168,2)
        grund = {"stoff":(.149,.111,.084),"borte":(.102,.032,.019),"leinen":(.65,.56,.44)}[name]
        n = g.neu("Bump",Height=wolle,Strength=.61,Distance=.002)
        g.fertig(g.mische(1,grund,g.rampe(wolle,.22,.77,.34,1.67),"MULTIPLY"),.94,n.outputs[0])
    elif name == "dunkel":
        g.fertig((.009, .006, .004), .95)
    else:
        raise ValueError(f"Unbekannter Baustoff {name}")


def blattkarte(name: str, bild: str) -> Any:
    """Spielpflanzen am Rand der Cycles-Wiese. Albedo in sRGB, Deckung linear."""
    g = Graph(name,{})
    farbe = g.bild(bild,g.uv)
    deckung = farbe.node.outputs["Alpha"]
    haut = g.neu("BsdfPrincipled",**{"Base Color":farbe,"Roughness":.86})
    licht = g.neu("BsdfTranslucent",Color=farbe)
    blatt = g.neu("MixShader",.15,haut.outputs[0],licht.outputs[0])
    frei = g.neu("BsdfTransparent")
    g.neu("OutputMaterial",Surface=g.neu("MixShader",deckung,frei.outputs[0],blatt.outputs[0]).outputs[0])
    return g.material


def erzeuge(blatt: dict, log: Callable[[str], None]) -> dict:
    karten, stoffe = {}, {}
    for name in (*HOLZ, "putz", "kalk", "unterputz", "bruchkante", "grobschnitt", *MINERAL, *METALL, "glas", "ziegel", "ersatzton", "moos", "efeu", "wiese", "dunkel", "stoff", "borte", "leinen", "horn", "rinde"):
        try:
            g = Graph(name, karten)
            stoff(g, name, blatt)
            stoffe[name] = g.material
        except Exception as fehler:
            raise RuntimeError(f"Stoff {name}, Blender {bpy.app.version_string}: {fehler}") from fehler
    log("Scans unter public/material: " + ", ".join(sorted(karten)))
    stoffe["diele"] = stoffe["brett"]
    stoffe["bandrolle"] = stoffe["rost"]
    return stoffe
