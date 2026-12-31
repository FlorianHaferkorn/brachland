---
last-reviewed: 2026-11-22
shelf-life-days: 180
---
# BRACHLAND — Story-Bibel v2

> **Ersetzt v1** (Versionsregel `_INDEX.md`). Grund: v1 beschrieb einen rundenbasierten Creature-Collector; seit
> ADR-0007 ist BRACHLAND ein Echtzeit-Nahkampfspiel, und Flo hat am 22.11.2026 vier Grundsatzfragen entschieden
> (Ledger D374). Unverändert aus v1 und hier nicht wiederholt: Vorgeschichte VERIDIA/Faulbrand (§2), Regenten-Tabelle
> (§5), Namensschema (§8), Kapitel-Template (§10). Offen/erledigt steht im Ledger, nicht hier.

Genre: 3D-Action-RPG mit Echtzeit-Nahkampf (ADR-0007), offene Welt auf realer Karte, Erzählung über Welt und Fundstücke.
Messlatte Erlebnis: Elden Ring (Flo, 22.11.2026) — entdecken statt geführt werden, Wege, die man verpassen kann,
Bewohner mit eigenen Wegen, ein Ende, das man sich erspielt. Übernommen wird die Bauweise, nicht die Gestalt (ADR-0004).

## 1. Der Kern in drei Sätzen

VERIDIA hat die Natur ersetzt; der Faulbrand ist ihr Notfallprotokoll, eine Bodensanierung, in der der Mensch nicht
mehr vorkommt. Der Brachgänger trägt eine Marke, mit der er Befallene **heilt statt tötet** — und mit jedem geheilten
Regenten liest er mehr vom Protokoll. Am Ende entscheidet er, wem das geheilte Land gehört.

## 2. Die Marke: heilen statt töten (D374)

- **Im Kampf:** Befallene werden niedergerungen (Haltung gebrochen, ADR-0007) und dann über die Marke **gereinigt**.
  Töten bleibt möglich und ist schneller; Reinigen kostet ein Zeitfenster, in dem der Brachgänger verwundbar ist.
- **In der Welt:** Gereinigte Tiere bleiben als reine Tiere im Revier und greifen nicht mehr an. Ein Revier, in dem
  überwiegend gereinigt wurde, wird ruhiger; eines, in dem getötet wurde, wird leer. Beides ist sichtbar.
- ~~**Verhärtete** leben. Die Marke kann sie nur mit Reinkulturen reinigen. Das gilt auch für die optionalen Bosse.~~
  **Seit D1774 (Flo, 31.12.2026):** Leicht und mittel befallene Tiere lassen sich reinigen. Ab Stufe 3 hat das Geflecht
  die Organe ersetzt. Solche Tiere, Verhärtete, Nebenbosse und Regenten kann man nur noch **erlösen**. Die Marke löst
  das Geflecht, das Tier wird ruhig und stirbt. **Im Spiel noch nicht umgesetzt.**
- **Mit dem Tod des Wirts endet die Heilbarkeit.** Wenn das Geflecht lebenswichtige Funktionen vollständig
  übernommen hat, kann es den Körper weiterbewegen. Die Marke spürt dann nur noch das Geflecht.
  Seine Zerstörung gilt weder als Jagd auf ein lebendes Tier noch als Rettung. Die Heilung des Tals
  lässt den Antrieb versiegen. Der Wirt kehrt nicht zurück.
- **Die Marke wächst** mit jedem Regenten: mehr Fassungsvermögen, ein Direktivkern als Elementarangriff
  (`BRACHLAND_Kernfunken_v1.md`), und ein weiteres Stück lesbares Protokoll.
  **Seit D411:** Als eigene Wirkung behält die Marke nur **Orten und Rufen** (Sensor, Rückruf); Elementangriffe kommen
  aus **Geräten** des Altbestands (Abflammgerät, Kohlensäurelöscher, Weidezaungerät, Räucherkanne in Kapitel 1,
  Kalkstreuer in Kapitel 2), die über denselben Elementkreis wirken (`BRACHLAND_Waffen-Baukasten_v1.md` §16–§23).
- **Gewicht:** Reinigen ist die Handlung der Enklaven-Erzählung („zurückverwandeln“). Mit dem Twist wird sie
  zweideutig: Wer reinigt, nimmt dem Land seine Therapie. Die Grünen Mönche zählen mit.
- Fangen, Team und Training aus v1 entfallen. Reiten bleibt als Bindung **eines** ~~gereinigten Tieres~~ Tieres: seit
  D411 **des letzten verwilderten Tragtiers des Försterhofs** (Bergpferd oder Maultier), befallen und zu reinigen —
  kein Wildtier des Œntals trägt in echter Grösse einen Erwachsenen (`BRACHLAND_Traversal_v2.md` §5,
  `BRACHLAND_Physik-Pruefung_v1.md` §4.2).
- **Setzung über die Welt (Flo, 22.11.2026, D411): Rauch beruhigt den Befall.** Real beruhigt Rauch nur Bienen: Er
  überdeckt den Alarmduft, das Volk frisst sich voll und wird träge. Im Spiel antwortet der Symbiont des Faulbrands auf
  Rauch **wie ein Bienenvolk** — Befallene werden ruhig und lassen sich von der Marke greifen (Zustand „ruhig“,
  Griff-Fenster ohne Schaden), sterben davon aber nicht und werden davon nicht rein. Das ist eine **benannte Abweichung** (D398), keine Physik: Sie gibt dem
  Heiler sein Gerät (die Räucherkanne öffnet das Griff-Fenster ohne Schaden) und der Imkerei der Enklave einen Platz.
  Was Rauch nicht tut: töten und heilen — das Heilen bleibt bei der Marke.

### Die Großen: warum manche Tiere riesig sind (D1774)

Flo, 31.12.2026: „passt so, wenn das erzählerisch in die Story und das Setting passt. Story soll ja imersiver sein als
die AAA Spiele die dafür bekannt sind“.

**Die Wahrheit hinter den Großen** (seit D1777 sprechen die Figuren sie aus): VERIDIAs Notfallprotokoll hat einen Zweck, „Bestand sichern, bis
Personal eintrifft“ (`../../content/fragmente/stammkarte.json`). Den Bestand führt es **in Kilogramm, nicht in Stück**.
Stirbt an einem Ort ein Tier, muss das nächste sein Gewicht mittragen. Am Ende ist dort nur noch eines übrig, und es
wiegt so viel wie alle zusammen. Es darf nicht sterben, weil der Bestand dann null wäre.

- **Größe heißt Verlust.** Wer vor einem Großen steht, steht vor allen, die dort einmal gelebt haben. Er ist kein
  Raubtier auf dem Thron, sondern der Letzte.
- **Warum der Körper hält:** Das Geflecht trägt, pumpt, ersetzt gealterte Organe und zieht Nährstoffe aus dem Boden.
  Ohne Geflecht könnte ein Körper dieser Größe nicht leben. Deshalb gibt es keine Heilung, nur die Erlösung.
- **Warum andere normal groß sind:** Wo es noch mehrere einer Art gibt, stimmt das Gewicht auch so. Im Umkreis eines
  Großen lebt deshalb kein zweites Tier seiner Art.
- **Herkunft bleibt Zufall:** Kein Großer wurde gezüchtet oder ausgesucht. Er war beim Kollaps da und blieb übrig.
- **Regent oder Nebenboss:** Der Regent ist zusätzlich mit der Anlage verwachsen, die in seiner Region zählt.

**Wie es der Spieler merkt.** ~~Niemand erklärt es, auch kein Archivtext.~~ **Seit D1777** erklärt es der Zähler am
Stausee in klaren Worten, bevor man dem Flussvater begegnet. Die Spuren bleiben als Beleg. Jeder Große hat drei Spuren: Vor der Begegnung
fehlt etwas (keine zweite Fledermaus, kein frischer Maulwurfshügel). Am Ort liegt eine Zählung, in der die Stückzahl
fällt und das Gewicht gleich bleibt. Nach der Erlösung kommt noch eine Zeile dazu. Wer nur kämpft, sieht ein Ungeheuer.
Wer beim zweiten oder dritten Zettel rechnet, versteht das Protokoll vor dem Ende des Spiels.

| Großer | Größe | Was in ihm steckt | Zettel am Ort (Entwurf) |
|---|---|---|---|
| **Fledermaus**, Halle am Gleisfeld | 6 m Spannweite, 123 kg | alle Mausohren aus dem Dachstuhl | „Sommerzählung Halle 3, Großes Mausohr. 4.112 Stück, 123 kg. 2.380 Stück, 123 kg. 306 Stück, 123 kg. 11 Stück, 123 kg. 1 Stück, 123 kg.“ |
| **Maulwurf**, Kieswerk | 3 m, rund eine Tonne | alle Maulwürfe im Talboden | offen |
| **Flussvater**, Wehr | 15 m | die Fische dieses Flussabschnitts | offen |

Die undichte Ladung für die Halle gibt es schon: der Wagen ohne Frachtbrief, „Tiere fernhalten“, Abfahrt leer
(`../../content/fragmente/zugmeldebuch.json`). Die Fledermaus fliegt nicht mehr, ein Flügel ist zerstört. Sie klettert,
horcht und lässt sich fallen.

**Physik (D398):** Dass ein Tier so wächst, ist eine benannte Abweichung. Gerechnet ist trotzdem: Ein Mausohr wiegt rund
30 g, 4.112 davon also 123 kg. Ein Maulwurf mit 14 cm und 100 g käme bei 3 m Länge auf rund eine Tonne, das sind
etwa 10.000 Tiere. ANNAHME, ungeprüft: die Besiedlungsdichte im Talboden und das Gewicht der Fledermaus bei dieser
Spannweite.

### VERIDIA, der Elfte und der Lohn (D1777, D1778)

**VERIDIA** war eine Firma, die vergifteten Boden heilen wollte. Sie züchtete einen Pilz, der das Gift aus der Erde
zieht, und das gelang. Dann wuchs der Pilz in die Tiere hinein, und die Firma machte trotzdem weiter. Seit achtzehn
Jahren läuft nur noch ihr Notfallprogramm.

**Aufhalten** lässt sich der Befall in drei Schritten: den Regenten erlösen (kein neuer Befall), das Gebiet mit drei
sauberen Proben heilen, das Hauptwerk abschalten. Wer den Pilz zu früh entfernt, lässt das Gift im Boden zurück.

**Die Hauptfigur ist der Elfte.** Elf Klammern wurden ausgegeben, zehn kamen zurück. Weil die elfte nie abgemeldet
wurde, gilt ihr Träger als anwesend, und das Programm wartet weiter. Die Hauptfigur weiß das nicht und erfährt es erst
im Aschefeld. Davor sagt niemand „Sie waren es“.

**Lohn je Regent:** eine Freigabe für die Klammer, ein Kern für die Waffe, Werkstoff und ein Stück Wahrheit.

| Regent | Freigabe | Öffnet |
|---|---|---|
| Flussvater | Wasser | Tore, Schleusen, Wassertüren |
| Brutmutter | Wärme | Heizrohre, vereiste Türen und Schächte |
| Werksleib | Strom | Aufzüge, Kräne, Seilbahnen |

Die Welt bessert sich sofort nach dem Sieg, noch einmal nach der nächsten Rast und ganz erst nach der Heilung.
Freigaben und neue Weltveränderungen sind **im Spiel noch nicht gebaut**.

⚠️ UNKLAR (Balance, nicht Story): Belohnung für Reinigen gegen Töten, damit beides eine echte Wahl bleibt. Vorschlag:
Töten gibt Material (Schmiede), Reinigen gibt Markenfortschritt und Reviergunst.

## 3. Weltstruktur: offen, mit zwei Wegen zu jedem Ziel (D374)

Flo, 22.11.2026: „Es soll entweder die Abkürzung mit einem neuen Tool geben oder einen längeren, schwierigeren,
beschwerlichen Lösungsweg ohne.“

**Regel:** Kein Ziel ist hart verschlossen. Zu jedem wichtigen Ort führen zwei Wege:

| | Der Werkzeugweg | Der beschwerliche Weg |
|---|---|---|
| Was | kurz, direkt, braucht eine Fähigkeit (Klettern, Schwimmen/Tauchen, Gleiten, Reiten) oder ein Fundstück | lang, gefährlich, ohne Werkzeug gangbar |
| Preis | man muss das Werkzeug erst verdienen | stärkere Gegner, Umwege, Ausdauer, Orientierung |
| Lohn | Tempo, und Rückwege werden zu Abkürzungen | eigene Fundstücke, die nur dort liegen; man ist „zu früh“ da |

- **Weiche Tore:** Stärke der Gegner, Gelände und Wetter lenken; nichts sagt „hier noch nicht“.
- **Harte Barrieren nur aus der Welt:** das Stauwasser oberhalb des Wehrs, die Befallsgrenze (über 1.000 m hört es auf) und die
  Regionsübergänge (ADR-0014). Auch sie haben den beschwerlichen Weg, wo es die Geografie hergibt.
- **Je Region:** ein Pflichtkern (Regent), drei Reinkultur-Orte in drei Himmelsrichtungen, und mindestens drei
  **verborgene Orte** mit eigenem Verhärteten, die niemand erwähnt — man findet sie über Gelände, Licht oder Fundstücke.
- **Zufluchten** sind Rastpunkte (Speichern, Rasten, Schmiede dort, wo ein Mensch lebt), verteilt in Ringen um die
  Enklave, je weiter draussen, desto seltener.
- **Führung:** Witterungsanzeige und Blickachsen, kein Auftragslog mit Kartenmarken (Story-Struktur v1 bleibt hier
  gültig).
- **Werkzeuge** (D388, D391, `BRACHLAND_Traversal_v2.md`): Schwimmen und Klettern sind ab Start in Grenzen möglich
  (17,8 m Wasser, kurze Wände); Tauchzeug, Kletterzeug, Gleiter und Reittier heben die Grenze auf. Keines liegt beim
  Regenten und keines einfach herum: jedes hinter einem optionalen Boss, einem Rätsel oder einer Nebenaufgabe.

## 4. Œntal: Stau, Unterstadt und Enklave (D374, geändert durch D1772)

> **D1772, Flo, 31.12.2026: Die Stadt ist trocken.** Sie liegt unterhalb des Wehrs, der Flussvater kann sie nicht
> fluten. Es entfallen die versunkene Stadt, der Tauchweg zum Wehr ohne Kampf und die Insel mit der Kapelle.

- **Überschwemmt ist nur das Tal oberhalb des Wehrs.** Der Flussvater steckt seit dem Frühjahr im Durchlass fest.
  Treibholz hat sich an ihm verkeilt, das Wasser steht bis zur Krone und läuft über. Unterhalb kommt faules Wasser an.
- **`flutlinie` 499 m** bleibt in den Regionsdaten als Stauziel am Wehr und als Grenze zwischen Hang und Talboden. Sie
  ist kein Wasserstand für die ganze Region.
- **Die Unterstadt ist verlassen und trocken**, mit dem Kirchturm als Ziel. 1.314 von 2.033 Gebäuden stehen unter
  495 m. Schlamm liegt nur nah am Bach: Im Frühjahr ging ein Schwall durch, bevor der Durchlass zu war (Annahme).
- **Die Enklave liegt auf der Hangterrasse** (x 650–750, z −280…−740, 505–525 m), mit Blick auf die leere Stadt. Die
  Bewohner sind dorthin gezogen, das alte Dorf ist geräumt.
- **Die Milbinger Straße ist Brache** (A-21 Option b), ohne Flutspuren.
- **Herkunft des Flussvaters** (Flo, 31.12.2026: „Wels ist mutiert zu dem was er ist, da er zur falschen Zeit am
  falschen Ort war als der Kollaps kam….irgendwie sowas“): ein gewöhnlicher Wels, den niemand gezüchtet oder eingesetzt
  hat. **Annahmen, von Flo nicht ausdrücklich bestätigt:** Die Gemeinde baute das Wehr gegen Hochwasser, VERIDIA machte
  ein Wasserwerk daraus. Mit dem Kollaps liefen die Symbionten aus den Filtern frei und wuchsen in ihn hinein; daher
  trägt er VERIDIAs Protokoll. Er wuchs weiter, bis er im Frühjahr stecken blieb. Echte Welse werden rund 3 m lang und
  bis etwa 80 Jahre alt. Seine 15 m sind eine benannte Abweichung (D398), der Grund steht in §2 unter „Die Großen“.
- **Der Name** bleibt ⚠️ UNKLAR („Mildorf“ ist ein Echo von Mühldorf, die Region ist Brannenburg) — Vorschlag folgt
  mit der Ortsliste.
- **Zeit:** 40–60 Jahre nach dem Kollaps gilt. Der Stau ist jung („seit dem Frühjahr“). „Achtzehn Jahre“ und „zwei
  Jahre“ in Fundtexten sind lokale Zeiten und werden beim Überarbeiten der Texte gegen diese Linie geprüft.

**Folgen für die Erkundung:**

| Ziel | Werkzeugweg | Beschwerlicher Weg |
|---|---|---|
| Flussvater am Wehr (Westufer; D380) | seit D1772 offen, der Tauchweg entfällt. Vorschlag: durch die Unterstadt, länger, mit Deckung und dem Kirchturm unterwegs | **der Uferweg** (≈ 1,7 km, fast eben): drei Engstellen mit je einem Verhärteten oder Rudel, keine Zuflucht bis hinter das Wehr |
| Reinkultur Nord (Absetzbecken) | mit Tauchzeug auf den Grund des Beckens | Hangweg über Feldscheune und Schuppen (1.082 m), dann 21 m ohne Werkzeug schwimmen — das Fundstück liegt auf dem Grund |
| Reinkultur West (Oberstollen, 963 m) | mit Kletterzeug die Stufe unter dem Grat | alter Almweg mit Lawinenstrich (2.097 m, 451 Höhenmeter) |
| Reinkultur Süd (Saatkammer, 601 m) | mit Gleiter vom Westhang (Absprung um −896 / 916, 1.330 m Flug) — erst West, dann segeln | Uferweg über den Stadel am Hangweg, dann bergauf (1.856 m, 99 Höhenmeter) |
| Kapelle über dem Kalkbruch, Kirchturm der Unterstadt | keiner nötig | zu Fuß durch die Unterstadt, von Anfang an offen |

Von der Terrasse selbst lässt sich nicht gleiten (höchstens 26 m über dem Talboden); Gleiten gehört den Westhängen
(D391). Die Westhälfte bekommt damit Zweck; die Unterstadt wird das Erkundungsgebiet des Kapitels.

**Zugang zum Flussvater (Flo, 22.11.2026, D380):** Das Gelände gibt keinen Weg „über Flutgrund“ her — das Wehr liegt am
Westufer, und von der Enklave führt ein trockener Uferweg hin (`BRACHLAND_Enklave_Lage_v2.md`). Entschieden: Der
Uferweg bleibt offen und **ist** der beschwerliche Weg; der Regent rückt nicht ins Wasser. Wer sich durchbeisst, steht
früh vor dem Flussvater — das ist gewollt (siehe §6: besiegbar ohne Reinkulturen, das Tal fällt dann trocken, bleibt
aber befallen).

~~**Der Weg zum Flussvater, nachgeschärft (Flo, 22.11.2026, D411):** „der Weg ohne Kampf“ durch das Wasser der
versunkenen Stadt.~~ Entfallen mit D1772. Das Tauchzeug behält seinen Zweck am Absetzbecken.

## 5. Fraktionen und die drei Enden (D374)

Am Werksleib (Aschefeld) entscheidet der Brachgänger, was mit dem Protokoll geschieht:

| Ende | Fraktion | Was geschieht | Preis |
|---|---|---|---|
| **Zurückdrehen** | Enklaven | Menschenland kehrt zurück | die neue Natur stirbt; der Boden ist wieder der kranke von früher |
| **Übernehmen** | Das Erbe | die Symbionten gehorchen wieder | eine neue Herrschaft über alles, was wächst |
| **Vollenden** | Grüne Mönche | das Land heilt zu Ende | der Mensch muss sich wandeln — der Brachgänger ist der Prototyp (Twist §3 v1) |

- **Erspielt, nicht gewählt:** Ein Ende steht nur offen, wenn die Geschichte seiner Fraktion verfolgt wurde. Jede
  Fraktion hat je Region **eine Figur** mit eigenem Weg (3–5 Stationen, zieht weiter, kann scheitern oder sterben,
  wenn man sie verpasst oder falsch handelt). ~~Kein Dialogbaum:~~ Die Figur spricht, der Spieler handelt (bringen,
  reinigen, töten, verschweigen). **Seit D860 (ADR-0022)** antwortet er den sechs Bewohnern von Brannburg auch, seit D1108 auch diesen Figuren.
- **Das Verhalten zählt mit:** Reinigen/Töten-Bilanz und der Umgang mit den Regenten (~~nach dem Sieg ansprechbar~~, D1774)
  färben, welche Figuren einem trauen.
- **Wer worauf schaut (D385):** Die Enklave schaut auf den Anteil der Gereinigten (geheilt oder geschlachtet?). Das
  Erbe schaut auf Macht (Waffe, Marke). Die Mönche zählen **jeden Eingriff** — ein gereinigtes Tier nimmt dem Land
  genauso etwas wie ein getötetes; ihr Vertrauen gewinnt, wer ausweicht und umgeht. Das ist der dritte Spielstil neben
  Schlächter und Heiler.
- **Menschen sind nicht reinigbar (D385).** Sie sind nicht befallen. Gegen menschliche Gegner endet der Kampf mit dem
  Haltungsbruch: Sie fliehen oder ergeben sich, und der Brachgänger entscheidet — töten, vertreiben, verschonen.
  (Gebaut seit D426: Aufgabe beim ersten Haltungsbruch, töten oder verschonen — [Reinigen v1 §6](BRACHLAND_Reinigen_v1.md);
  Flucht/vertreiben noch nicht.)
  **Ausnahme:** Menschen, die sich dem Befall freiwillig ausgesetzt haben (Mönche im Endstadium), sind reinigbar. Dort
  ist Reinigen ein Übergriff gegen den Willen des anderen.
- **Kapitel 1 setzt die drei Figuren:** eine aus der Enklave (will den Flussvater tot), einen Mönch am Stau („Er
  reinigt nur“), einen Boten des Erbes (erscheint nach dem Wandel mit einem Handel).

## 6. Kapitel 1 — „Œntal“ (Bogen, ersetzt v1 §9)

0. **Der Weg nach Brannburg (D381).** Das Spiel beginnt draussen im Brachland, rund einen Kilometer von der Enklave.
   Man kämpft sich hin: Bewegung, erster Kampf, erstes Reinigen, erste Zuflucht, ein harter Gegner vor dem Tor. Das
   ist die Lehrstrecke — ohne Texttafeln, die Welt lehrt.
1. **Ankunft auf der Terrasse.** Die Enklave misstraut der Marke. Unten liegt die leere Unterstadt.
2. **Das stehende Wasser.** Die Enklave will den Flussvater tot; der Mönch warnt. Erste Reinigung als Lehrstück.
3. **Drei Reinkulturen in drei Richtungen**, in beliebiger Reihenfolge, je mit Werkzeugweg und beschwerlichem Weg.
   Unterwegs: die drei Fraktionsfiguren, verborgene Orte, die Unterstadt.
4. **Der Flussvater** im Durchlass des Wehrs. ~~Töten oder reinigen, danach ist er ansprechbar.~~ Seit D1774 wird er in
   jedem Fall nur erlöst. Der Satz Reinkulturen heilt das Tal, nicht ihn. Aus der Anlage kommt das erste Protokoll-Fragment.
5. **Wandel.** Der Stau läuft ab (ein Weltzustand je Region), das Tal oberhalb des Wehrs fällt trocken, der Bach wird klar.
   Der Bote des Erbes kommt.

Der Flussvater ist **ohne** Reinkulturen erreichbar und besiegbar (beschwerlicher Weg). Der Stau läuft dann
ab, das Tal bleibt aber befallen; die Heilung der Region braucht die Reinkulturen. Auch das ist ein Zustand, mit dem
man weiterspielen kann.

## 7. Was daraus als Nächstes folgt

1. Ortsliste Œntal neu setzen (Enklave, Zufluchten in Ringen, drei Reinkulturen, drei verborgene Orte, drei
   Fraktionsfiguren mit Stationen) — `BRACHLAND_Enklave_Lage_v1.md` wird zur v2 mit Koordinaten.
2. `flutlinie` in die Regionsdaten, Verfallsregel ADR-0017 daran hängen.
3. Aufträge und Fundtexte gegen Zeitlinie und neue Lage prüfen (17 Aufträge, 14 Fundstücke).
4. Reinigen als Kampfhandlung entwerfen (Kampfsystem, ADR-0007) und simulieren.
5. Traversal v1 auf „Werkzeugweg statt Verbot“ umstellen — `BRACHLAND_Traversal_v2.md` (D388, D391).
