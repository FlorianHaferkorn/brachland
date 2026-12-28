"""D1720 · Gemeinsame Cycles-Stoffe. UV in Metern, V längs der Holzfaser.

CC0-Nachweise in assets/HERKUNFT.md. D373 liefert die Idee der Regenprojektion
und der getrennten Faser- und Weltkoordinaten. Das Relief verändert keine Maße.
Farbwerte (linear), Alterung, Glanz, Texturdichten und Reliefstärken sind
optische Setzungen. Längen in m, Rauschfrequenzen in 1/m.
"""
from pathlib import Path
from typing import Any, Callable

import bpy
from teile import ladennagel

ORDNER = Path(__file__).resolve().parents[2] / "public" / "material"
HOLZ = ("holz", "frisch", "brett", "hirn", "spaltholz", "laden", "daube")
MINERAL = {
    # Dateistamm, Kachelbreite, Tönung der Albedo, Stärke der Tangentennormale
    "putz": ("dorf-1684-white_rough_plaster", 1.65, (1.16, 1.08, .96), 1.42),
    "kalk": ("dorf-1684-white_rough_plaster", 1.65, (1, .95, .84), .74),
    "unterputz": ("dorf-1684-grey_plaster_02", 1.45, (1.04, .91, .73), 1.38),
    "nagelfluh": ("biberstein", .74, (1, .9, .8), 1.25),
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


def regen(g: Graph, b: dict) -> Any:
    """Schlagregen wie D373 mit 1:2 Drift gegen das Lot, stärker aus Westen."""
    r = g.rechne
    rand_x = r("MINIMUM", g.x, r("SUBTRACT", b["laenge"], g.x))
    rand_y = r("SUBTRACT", b["breite"] / 2, r("ABSOLUTE", g.y))
    schutz = r("ADD", b["ueberstand"], r("MINIMUM", rand_x, rand_y))
    fall = r("SUBTRACT", b["traufe"], g.z)
    eintrag = r("SUBTRACT", r("MULTIPLY", fall, .5), schutz)
    west = g.rampe(g.x, 0, b["laenge"] / 3, .64, 0)
    return g.rampe(r("ADD", eintrag, west), -.85, 1.3, .12, 1)


def boden(g: Graph) -> Any:
    # Wechselnde Kapillarhöhe und Spritzwasser, unabhängig von Brett-UV.
    hoehe = g.rampe(g.wolke(g.ort, 2.8, 5), .23, .78, .08, .73)
    return g.rampe(g.rechne("SUBTRACT", hoehe, g.z), -.33, .21)


def fensterlauf(g: Graph, b: dict, oben: bool = False) -> Any:
    """Wasser tropft an beiden Bankenden ab und verläuft abwärts auf der Wand."""
    r, f = g.rechne, b["fenster"]

    def zeile(achse: Any, mitten: list, bank: float) -> Any:
        nah = 0
        for mitte in mitten:
            abstand = r("ABSOLUTE", r("SUBTRACT", achse, mitte))
            ecke = r("ABSOLUTE", r("SUBTRACT", abstand, f["breite"] / 2))
            nah = r("MAXIMUM", nah, g.rampe(ecke, .014, .135, 1, 0))
        weg = r("SUBTRACT", bank, g.z)
        unterhalb = r("MULTIPLY", g.rampe(weg, -.04, 0), g.rampe(weg, .07, .83, 1, 0))
        return r("MULTIPLY", nah, unterhalb)

    if oben:
        vorne = zeile(g.x, b["raster"], b["geschoss"] + f["oben"])
    else:
        eg = [x for x in b["raster"] if x != b["tuer"]["x"]]
        vorne = zeile(g.x, eg, f["bruestung"])
    maske = r("MULTIPLY", vorne, g.rampe(g.y, -b["breite"] / 2, 0, 1, 0))
    if not oben:
        giebel = zeile(g.y, [0], f["bruestung"])
        west = r("MULTIPLY", giebel, g.rampe(g.x, 0, b["laenge"] / 2, 1, 0))
        maske = r("MAXIMUM", maske, west)
    laeufe = g.wolke(g.skala(g.ort, (32, 32, 2)), 1)
    return r("MULTIPLY", maske, g.rampe(laeufe, .28, .67, .1, 1))


def putzrisse(g: Graph, b: dict) -> Any:
    """Feine Kerbrisse ab einspringenden Öffnungsecken wie bei D373."""
    r, f, t = g.rechne, b["fenster"], b["tuer"]
    # Nur die Südwand. Die feineren Auslenkungen folgen dem Zuschlag.
    breit = b["putz"]["raster"]
    a = g.rampe(g.wolke(g.ort,4),.28,.72,-.32,.32)
    k = g.rampe(g.wolke(g.ort,41,2),.28,.72,-.045,.045)
    versatz = r("MULTIPLY",r("ADD",a,k),breit)
    maske = 0
    ecken = [(t["x"]-t["breite"]/2,t["hoehe"],-1,1)]
    for i,x in enumerate(b["raster"]):
        if x != t["x"]:
            seite = 1 if i%2 else -1
            ecken.append((x+seite*f["breite"]/2,f["bruestung"],seite,-1))
    for x,z,seite,richtung in ecken:
        weg = r("MULTIPLY",r("SUBTRACT",g.z,z),richtung)
        aktiv = g.rampe(weg,0,breit*.32)
        quer = r("ADD",r("MULTIPLY",weg,seite*.72),r("MULTIPLY",aktiv,versatz))
        abstand = r("ABSOLUTE",r("SUBTRACT",r("SUBTRACT",g.x,x),quer))
        spalt = g.rampe(abstand,0,b["putz"]["oberputz"]*.56,1,0)
        ende = r("MULTIPLY",g.rampe(weg,-.001,0),g.rampe(weg,breit*.6,breit*1.6,1,0))
        maske = r("MAXIMUM",maske,r("MULTIPLY",spalt,ende))
    return r("MULTIPLY",maske,g.rampe(g.y,-b["breite"]/2,0,1,0))


def mineral(g: Graph, name: str, b: dict) -> None:
    stamm, meter, ton, staerke = MINERAL[name]
    farbe, normal = ("-Diffuse", "-nor_gl") if stamm.startswith("dorf-") else ("-farbe", "-normal")
    uv = g.skala(g.uv, (1 / meter,) * 3)
    scan = g.bild(stamm + farbe, uv)
    relief = g.bild(stamm + normal, uv, True)
    n = g.neu("NormalMap", Strength=staerke, Color=relief).outputs["Normal"]
    grund = g.mische(1, scan, ton, "MULTIPLY")
    fleck = g.rampe(g.wolke(g.ort, 1.75, 4), .31, .75, .1, .95)
    schmutz = g.rechne("MULTIPLY", fleck, regen(g, b))
    grund = g.mische(schmutz, grund, (.58, .53, .47), "MULTIPLY")
    if name in ("putz", "unterputz", "kalk"):
        grund = g.mische(fensterlauf(g, b), grund, (.31, .28, .21), "MULTIPLY")
    r = g.rechne
    if name in ("putz", "unterputz"):
        # Einzelne Körner, Löcher und dünne Kalkreste auf der zweiten Schicht.
        korn = g.wolke(g.ort, 93, 2)
        poren = g.rampe(korn,.59,.72)
        bruch = g.wolke(g.ort, 14, 5)
        kruste = g.rampe(r("ADD",bruch,r("MULTIPLY",korn,.43)),.76,.86)
        grund = g.mische(kruste, grund, (1.21,1.19,1.16) if name == "putz"
                         else (1.62,1.68,1.78), "MULTIPLY")
        grund = g.mische(poren,grund,(.48,.39,.33),"MULTIPLY")
        # Staub und abgeriebene Kalkmilch bilden Übergänge im Zentimeterbereich.
        # Unregelmäßige Inseln, keine periodische Struktur auf der Putzfläche.
        kalk = g.rampe(r("ADD",bruch,r("MULTIPLY",fleck,.32)),.785,.85)
        grund = g.mische(kalk,grund,(.64,.55,.44),"MULTIPLY")
        hoehe = r("SUBTRACT",r("MULTIPLY",kruste,.65),poren)
        if name == "putz":
            riss = putzrisse(g,b)
            hoehe = r("SUBTRACT",hoehe,riss)
            grund = g.mische(riss,grund,(.062,.037,.023))
        n = g.neu("Bump", Height=hoehe, Strength=.66, Distance=.0028, Normal=n).outputs[0]
    elif name in ("feldstein","nagelfluh"):
        # Die Felsaufnahme enthält Flechten. Den Steinfarbton nur schwach übernehmen.
        grund = g.mische(.84,grund,g.neu("RGBToBW",grund).outputs[0])
        grund = g.mische(1,grund,(1.13,1.02,.87),"MULTIPLY")
        grund = g.mische(.42,grund,(.184,.157,.125))
    nass = boden(g)
    grund = g.mische(nass, grund, (.37, .44, .23), "MULTIPLY")
    wuchs = g.wolke(g.ort, 8, 5)
    alge = r("MULTIPLY", nass, g.rampe(wuchs,.32,.58))
    gruen = g.mische(wuchs,(.019,.032,.006),(.088,.121,.023))
    g.fertig(g.mische(alge, grund, gruen), g.rampe(nass, 0, 1, .88, .51), n, fase=.0025)


def lackrest(g: Graph, name: str, b: dict, quer: Any, ader: Any, faser: Any) -> Any:
    """Die Faser gibt die Bruchrichtung vor, die Benetzung die Reichweite."""
    r = g.rechne
    maske = g.neu("UVMap")
    maske.uv_map = "Anstrich"
    x,z,_ = g.neu("SeparateXYZ",maske.outputs[0]).outputs
    rand = r("MINIMUM",quer,r("SUBTRACT",1,quer))
    kante = g.rampe(rand,.002,.095,1,0)
    nagel = 0
    if name == "laden":
        f,l = b["fenster"],b["laden"]
        h = f["hoehe"]-f["bank"]-3*l["luft"]
        unten = g.rampe(z,-.75*h,-.61*h,1,0)
        radius = l["eisen"]*1.35
        x = r("ABSOLUTE",x)
        for u,v in ladennagel(b,1):
            d = g.neu("CombineXYZ",r("SUBTRACT",x,u),r("SUBTRACT",z,v),0)
            norm = g.neu("VectorMath",d.outputs[0])
            norm.operation = "LENGTH"
            nagel = r("MAXIMUM",nagel,g.rampe(norm.outputs["Value"],radius,3*radius,1,0))
    else:
        unten = g.rampe(z,0,b["vorplatz"]["fass"][1]*.19,1,0)
    verletzung = r("MAXIMUM",r("MAXIMUM",kante,unten),nagel)
    # Unter der Laube liegt der zweite Regenschatten. Bei 1:2 Drift
    # erreicht nur ein Teil des Schlagregens die unteren Flügel.
    weg = r("SUBTRACT",b["geschoss"],g.z)
    deckung = r("MULTIPLY",g.rampe(weg,0,.06),g.rampe(weg,1,2*b["laube"]["tiefe"],.73,0))
    regenmenge = r("MULTIPLY",regen(g,b),r("SUBTRACT",1,deckung))
    schaden = r("ADD",r("MULTIPLY",regenmenge,.19),r("MULTIPLY",verletzung,.29))
    riss = r("ADD",ader,r("MULTIPLY",faser,.32))
    # Kleine Fehlstellen im ungeschützten Feld, breite Ausbrüche an
    # den Schnittkanten. Keine Aufhellung intakter Lackflächen.
    return g.rampe(r("ADD",riss,schaden),.939,.989,1,0)


def holz(g: Graph, name: str, b: dict) -> None:
    r = g.rechne
    # Linke Hälfte des linearen Atlas aus tools/holzbeton.py, R = Kontrast.
    # Versatz je Instanz, Rand einrücken, damit kein Beton in die Faser filtert.
    ort = g.skala(g.uv, (.86, .51, 1), g.los)
    kachel = g.neu("VectorMath", ort)
    kachel.operation = "FRACTION"
    uv = g.skala(kachel.outputs[0], (.496, .992, 1), (.002, .004, 0))
    hell = g.neu("SeparateColor", g.bild("haus-werkstoff", uv, True)).outputs[0]
    normal = None
    if name in ("hirn","spaltholz"):
        # Der Markkanal liegt selten in der Mitte des Zuschnitts.
        mitte = g.skala(g.uv,(1,1.12,1),g.neu("CombineXYZ",
                        g.rampe(g.los,0,1,-.042,.039),-.018,0).outputs[0])
        ring = g.neu("TexWave", Vector=mitte, Scale=31, Distortion=13, Detail=4)
        ring.wave_type = "RINGS"
        ring.rings_direction = "Z"
        faser = ring.outputs["Fac"]
        x,y,_ = g.neu("SeparateXYZ",mitte).outputs
        winkel = r("ARCTAN2",y,x)
        strahl = r("ADD",r("MULTIPLY",winkel,4),r("ADD",g.wolke(g.ort,19),r("MULTIPLY",g.los,6)))
        riss = g.rampe(r("ABSOLUTE",r("SINE",strahl)),0,.15,1,0)
        riss = r("MULTIPLY",riss,g.rampe(g.wolke(g.ort,14),.37,.6))
        hell = r("ADD",g.wolke(g.ort,56),r("MULTIPLY",faser,.13))
        faser = r("MULTIPLY",faser,.36)
        grund = g.mische(g.wolke(g.ort,8),(.069,.048,.03),(.24,.18,.13))
        if name == "spaltholz":
            grund = g.mische(g.los,(.19,.115,.065),(.52,.339,.174))
    else:
        # D298, weathered_planks. Je Brett nur ein Streifen zwischen zwei
        # Fugen des Scans. Die Faser folgt der Längsachse des Zuschnitts.
        schnitt = g.neu("UVMap")
        schnitt.uv_map = "Brett"
        u,v,_ = g.neu("SeparateXYZ",schnitt.outputs[0]).outputs
        spalte = r("FRACT", r("ADD",g.los,r("MULTIPLY",r("FLOOR",u),.38197)))
        spalte = r("FLOOR",r("MULTIPLY",spalte,8))
        quer = r("FRACT",u)
        x = r("ADD",.08,r("ADD",r("MULTIPLY",spalte,.109),r("MULTIPLY",quer,.079)))
        y = r("FRACT",r("ADD",r("MULTIPLY",v,.5),g.los))
        ausschnitt = g.skala(g.neu("CombineXYZ",x,y,0).outputs[0],(.4921875,)*3,(.50390625,.50390625,0))
        scan = g.bild("hof-scans",ausschnitt)
        # Dieselbe Brettstelle für Faser, Auswaschung und Normalen. D298
        # liefert die Tangentennormale bereits in OpenGL-Richtung.
        normal = g.neu("NormalMap",Strength=1.28,
                       Color=g.bild("hof-scans-nor",ausschnitt,True)).outputs[0]
        licht = g.neu("RGBToBW",scan).outputs[0]
        hell = r("ADD",r("MULTIPLY",hell,.48),g.rampe(licht,.018,.21,.01,.68))
        faser = g.wolke(g.skala(ort,(177,4,1)),1,3)
        laengs = g.wolke(g.skala(ort,(86,2.4,1)),1,3)
        riss = g.rampe(r("ADD",laengs,r("MULTIPLY",faser,.27)),.767,.816)
        blass = regen(g,b)
        if name == "brett":
            blass = g.rampe(blass,0,1,.43,1)
        grund = g.mische(blass,(.112,.058,.031),(.192,.156,.121))
        # Bretter sind verschieden stark ausgewaschen. Zuschnittnummer und
        # Instanz halten den Farbton über die ganze Brettfläche konstant.
        grund = g.mische(1,grund,g.rampe(spalte,0,7,.63,1.32),"MULTIPLY")
        if name == "frisch":
            grund = (.34,.193,.087)
        if name in ("laden","daube"):
            lack = lackrest(g,name,b,quer,laengs,faser)
            anstrich = (.048,.075,.05) if name == "laden" else (.056,.096,.119)
            grund = g.mische(lack,grund,anstrich)
            hell = r("ADD",hell,r("MULTIPLY",lack,.065))
    rille = r("SUBTRACT",r("ADD",hell,r("MULTIPLY",faser,.42)),r("MULTIPLY",riss,.37))
    grund = g.mische(1,grund,g.rampe(rille,.37,1.11,.12,1.94),"MULTIPLY")
    grund = g.mische(riss,grund,(.023,.014,.008))
    if name == "holz":
        grund = g.mische(fensterlauf(g,b,oben=True),grund,(.45,.41,.32),"MULTIPLY")
    # Einzelne Kolonien auf der Westseite statt heller Spritzer auf jedem Holz.
    west = g.rampe(g.x,0,b["laube"]["tiefe"],1,0)
    insel = g.rampe(g.wolke(g.ort,2.4,4),.59,.67)
    flechte = r("MULTIPLY",r("MULTIPLY",west,regen(g,b)),insel)
    flechte = r("MULTIPLY",flechte,g.rampe(g.wolke(g.ort,31,4),.48,.61))
    grund = g.mische(flechte,grund,(.154,.163,.084))
    grund = g.mische(boden(g),grund,(.35,.32,.22),"MULTIPLY")
    relief = g.neu("Bump",Height=rille,Strength=.87,Distance=.007,Normal=normal)
    g.fertig(grund,g.rampe(hell,.1,.9,.88,.53),relief.outputs["Normal"],fase=.003)


def stoff(g: Graph, name: str, b: dict) -> None:
    if name in HOLZ:
        holz(g, name, b)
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
    for name in (*HOLZ, *MINERAL, *METALL, "glas", "ziegel", "ersatzton", "moos", "efeu", "wiese", "dunkel", "stoff", "borte", "leinen", "horn", "rinde"):
        try:
            g = Graph(name, karten)
            stoff(g, name, blatt)
            stoffe[name] = g.material
        except Exception as fehler:
            raise RuntimeError(f"Stoff {name}, Blender {bpy.app.version_string}: {fehler}") from fehler
    log("Scans unter public/material: " + ", ".join(sorted(karten)))
    stoffe["bandrolle"] = stoffe["rost"]
    return stoffe
