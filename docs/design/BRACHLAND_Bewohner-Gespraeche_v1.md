---
last-reviewed: 2026-12-22
shelf-life-days: 180
---
# BRACHLAND — Gespräche, Alltag und Gedächtnis für fünf Bewohner v1

> **D884, Entwurf, nichts gebaut.** Alte, Bursche, Wirt, Förster, Schmiedin. Die Magd und der Unterbau gehören dem Mac.
> Form: ADR-0022, Figuren: Bewohner v1 (beide auf dem Branch `claude/finale-story-674f9d`, noch nicht hier). Die zwei
> Probegespräche dort (Bursche mit dem Spieß, Alte mit dem Heft) gelten weiter und stehen hier nicht noch einmal.

**So ist jedes Gespräch aufgeschrieben:** Kennung · Bedingung mit den Arten, die es in `src/data/schema.ts` schon gibt
(`finde`, `auftrag`, `regent`, `heile`) · Ort und Zeit · Repliken · Antworten (*gelogen* steht dabei, im Spiel nicht) ·
sofort · später · was gemerkt wird. Kursiv ist Handlung. Weggehen ist immer möglich.

## 1. Der Wirt

### `wirt-neunzehn` — nach `finde pegellatte`, solange der Flussvater lebt, abends am Tresen

> „Zu ist. Setzen Sie sich.“
>
> „Suppe gibt's keine. Da ist noch was im Topf, das hat der Förster gebracht, und wenn der was bringt, frag ich nicht.“
>
> *Hinten ruft einer, der Krug rinnt.* „Dann trink halt schneller!“
>
> *Leiser, mit dem Lappen in der Hand:* „Waren Sie unten? An der Latte?“

**1. „Neunzehn Kerben. Alle gleich hoch.“**

> „Neunzehn. Ich war bei siebzehn. Zwei hab ich wohl verschlafen.“
>
> „Dreißig Sandsäcke hab ich gefüllt. Mit dem Suppenschöpfer, die Schaufel hat ja der Förster.“
>
> „Kein Wort zu denen da. Und zahlen brauchen Sie nicht. Zahlt eh keiner, aber Sie extra nicht.“

*Sofort:* `die-letzte-kerbe` ist erledigt. *Später:* Nach der nächsten Rast liegen die Sandsäcke als Bank vor der Tür.
*Gemerkt:* `wirt-weiss-es`.

**2. „Es steigt.“** *(gelogen)*

> „So. Steigt.“ *Er wischt eine Stelle, die trocken ist.* „Dann wird's wohl steigen.“
>
> „Dann kommt morgen der Keller auf den Dachboden. Zum dritten Mal. Letztes Mal hab ich die Gurken oben vergessen, im
> Juli. Das riechen Sie heute noch, wenn Sie bei der Treppe stehen.“

*Sofort:* Der Auftrag ist erledigt, der Lohn derselbe. *Später:* Fässer auf der Stiege. Die Schmiedin: „Er schleppt
wieder. Meine Leiter hat er auch.“ *Gemerkt:* `wirt-belogen`.

**3. „Fragen Sie die Pegelwartin.“**

> „Die frag ich nicht. Die sagt mir's ja jeden Morgen.“

*Sofort:* Der Auftrag bleibt offen, 1 und 2 bleiben wählbar. *Später:* Am nächsten Morgen steht er neben der Pegelwartin
an der Wand und hält ihr die Kreide. Er fragt sie nichts.

### `wirt-mantel` — nach `auftrag was-der-tresen-weiss`, abends

*Am Haken neben der Tür hängt ein Mantel, seit Sie das erste Mal da waren.*

> „Vorsicht, der ist heiß. Und lassen Sie den Löffel da, ich hab nur noch vier.“
>
> „Der letzte, der da hinauf ist, der hat jeden Abend vom Absetzbecken angefangen. Jeden Abend. Irgendwann hab ich
> gesagt, dann geh halt hin.“
>
> „Haben Sie ihn gesehen, da oben?“

**1. „Nein. Den nicht.“**

> „Nein. Gut.“ *Er rückt den Topf, der gerade steht.*
>
> „Wollen Sie den Mantel? Der passt Ihnen nicht. An den Schultern vielleicht.“

*Sofort:* Der Mantel gehört Ihnen, wenn Sie ihn nehmen (Zeug, Wert offen). *Später:* Der Haken bleibt leer, auch im Winter
hängt keiner etwas hin. *Gemerkt:* `wirt-mantel-frei`.

**2. „Er lässt grüßen.“** *(gelogen)*

> „Der? Grüßen?“ *Er lacht.* „Der hat hier vier Wochen gewohnt und nicht einmal gegrüßt.“
>
> „So. Na dann.“

*Sofort:* Er schenkt Ihnen nach. *Später:* Jeden Abend steht ein volles Glas unter dem Mantel. Er kippt es morgens in den
Hof und schenkt abends neu ein. *Gemerkt:* `wirt-wartet`.

**3.** *Den Tee trinken und nichts sagen.*

> „Trinken Sie aus, ich sperr zu.“

*Sofort:* Er sperrt nicht zu. *Später:* Der Mantel hängt am nächsten Abend hinter dem Tresen statt an der Tür.

## 2. Der Förster

### `foerster-keil` — nach `finde jagdhuette`, tagsüber am Waldrand

*Er sitzt am Schnitzbock und zieht einen Keil ab.*

> „Setzen Sie sich hinten drauf, der Bock wandert. Und die Füße weg, da fliegt's.“
>
> „Die von der Schmiedin sind schon gut. Aber Buche quillt, die sitzt dann.“
>
> „Drüben war man lang nicht mehr. Der Weg wird schlecht sein. Die Traufe hat sicher was hineingeworfen.“

**1. „Da stehen zwei Teller auf dem Tisch.“**

> „Samstags hat man immer —“ *Er zieht weiter, an der falschen Kante.*
>
> „Den da kann man wegwerfen. Geben Sie her.“

*Sofort:* Er wirft den Keil in die Späne und fängt keinen neuen an. *Später:* Samstags, das heißt jede siebte Rast, geht er
hinüber. Man trifft ihn auf dem Weg mit einem Topf, und er redet dann nur über den Weg. *Gemerkt:* `foerster-geht-hin`.

**2. „Die Keile halten.“**

> „Ja. Buche.“
>
> „Der Keiler dort, um den gehen Sie herum. Der tut nichts, wenn man außen bleibt.“

*Sofort:* Er schiebt mit dem Schuh die Späne weg und zieht die Runde des Keilers in den Boden. Der Abstand steht danach
im Heft. *Später:* An der Tür
steckt ein siebter Keil, frisch. *Gemerkt:* `foerster-haelt-zu`.

**3.** *Sitzen bleiben, bis er fertig ist.*

> „Sie sind schwerer, als man meint. Geht gut so.“

*Sofort:* Er gibt Ihnen den Keil mit und sagt nicht, wofür. *Später:* Er hat den Bock mit einem Stein beschwert und fängt
wieder vom Weg an. 1 und 2 bleiben wählbar. Liegt der Keil an der Hütte, bringt er ihn selber zurück.

### `foerster-stehendes-holz` — nach `regent flussvater`, am Rand des abgelaufenen Wassers

*Er geht von Stamm zu Stamm und klopft mit dem Beilrücken.*

> „Hin. Hin. Die Erle da, die hat das nicht einmal gemerkt.“
>
> „Fichte mag keine nassen Füße. Ein Sommer, und oben ist sie noch grün, da sieht man's ihr gar nicht an.“
>
> „Vierhundert ungefähr. Der Käfer riecht das bis ins Moos hinüber.“
>
> „Dem Wirt geht das Holz aus. Andererseits, der Specht ist schon drin. Was meinen Sie, umschneiden?“

**1. „Umschneiden.“**

> „Dann braucht man die Säge vom Wirt und zwei, die nicht reden beim Ziehen. Also den Burschen nicht.“
>
> „Brennen tut's erst übernächsten Winter. Bis dahin nimmt der Wirt die Stühle.“

*Später:* Stämme am Weg, am Wirtshaus Scheite bis unters Fenster. Der Hang ist an der Stelle kahl. *Gemerkt:* `holz-geholt`.

**2. „Stehen lassen.“**

> „Dann geht der Käfer in den Hangwald. Ein paar kostet's da schon.“

*Später:* Die Stämme stehen grau und voller Löcher, morgens hört man es klopfen. Am Hang darüber werden einzelne
Fichten braun.
*Gemerkt:* `holz-steht`.

**3. „Das ist Ihr Wald.“**

> „Bis zur Kante schon.“

*Sofort:* Er klopft weiter und zählt jetzt laut. *Später:* Er holt die Hälfte, am unteren Rand, wo man es vom Dorf aus sieht.

⚠️ UNKLAR: ob Stämme je Weltzustand verschwinden können | Annahme: ja, als eigene Gruppe unter der Flutlinie | gehört `src/world/`.

## 3. Die Schmiedin

### `schmiedin-elf` — nach `finde werkstor-aushang`, tagsüber an der Esse

*Sie schmiedet und hört nicht auf.*

> „Reden Sie. Das Eisen wird kalt.“
>
> „Elf Stück hat er gemacht. Bezahlt haben sie in Fleisch, zwei Winter lang. Ich hab gemeint, das ist normal.“
>
> „Also. Wie viele sind zurück?“

**1. „Zehn sind zurück.“**

> „Dann her damit.“ *Sie nimmt Ihren Arm und legt ihn auf den Amboss wie ein Werkstück.*
>
> „Der Niet ist gut. Der da nicht, den hat er schnell gemacht. Das war dann ein Freitag.“
>
> „Wenn's drückt, kommen Sie her. Selber gefeilt wird nicht.“

*Sofort:* `was-am-werkstor-haengt` ist erledigt, der Niet sitzt. *Später:* Auf der Werkbank liegt das Auftragsbuch ihres
Vaters, aufgeschlagen und mit einem Hammer beschwert. Elf Zeilen, eine hat sie nachgezogen. *Gemerkt:* `schmiedin-kennt-elf`.

**2. „Der Kasten ist leer.“** *(gelogen)*

> „Leer. Ist das Glas hin?“
>
> *Sie schlägt daneben. Das passiert ihr sonst nicht.* „Morgen brauchen Sie nicht kommen, da ist zu.“

*Sofort:* Der Auftrag ist erledigt, den Niet sieht sie nicht an. *Später:* Eine Rast lang ist die Esse aus. Danach setzt sie
den Niet, ohne ein Wort, und sagt dann: „Das Glas ist ganz.“ Der Lohn ist derselbe, das Auftragsbuch bekommt man nie zu sehen. *Gemerkt:* `schmiedin-belogen`.

**3.** *Den Arm auf den Amboss legen, ohne etwas zu sagen.*

> „Runter da, da gehört das Eisen hin.“
>
> *Dann schaut sie doch hin.* „Und das haben die so genommen.“

*Sofort:* Der Auftrag ist erledigt, der Niet sitzt. *Später:* Neben der Esse hängt eine Zeichnung der Klammer, mit Maßen.
Ein Niet ist anders gezeichnet, als er ist. *Gemerkt:* `schmiedin-kennt-elf`.

### `schmiedin-kern` — nach `auftrag der-kern-im-stau`, wenn der Bote am Bahnhof war

> „Der mit den Stiefeln war da. Hat die Zange falsch herum aufgehängt.“
>
> „Zahlen will er in Stahl. Stangen, mit Stempel. So was hab ich seit der Lehre nicht mehr in der Hand gehabt.“
>
> *Der Kern liegt in einem Eimer Sand.* „Dreimal ist mir das Harz gerissen. Jetzt hält's. Wo soll er hin?“

**1. „An meinen Arm.“**

> „Dann stillhalten. Das wird warm.“

*Sofort:* Der Kern sitzt an der Marke. *Später:* Der Bote grüßt sie nicht mehr. Die Zange hängt richtig herum.
*Gemerkt:* `kern-marke`.

**2. „Geben Sie ihn dem Boten.“**

> „Gut.“ *Sie wiegt den Eimer in der Hand.* „Den Eimer will ich aber wieder.“

*Sofort:* Die Marke bleibt, wie sie ist. *Später:* Sechs Stangen Stahl an der Wand, eine Waffenstufe kostet einmal kein
Material. Der Eimer kommt nicht zurück, und das hört jeder, der bei ihr etwas will. *Gemerkt:* `kern-bote`.

**3. „Behalten Sie ihn.“**

> „Im Sand kann er stehen. Aber nicht ewig, ich brauch den Eimer.“

*Später:* Er steht da. 1 und 2 bleiben wählbar.

⚠️ UNKLAR: Antwort 2 braucht einen Ausgang im Fortschritt der Marke, den es nicht gibt | Annahme: Quests v1 F6 b gilt | erst
bauen, wenn der Unterbau steht.

## 4. Der Bursche

### `bursche-ueberlauf` — nach `finde stauwehr`, solange der Flussvater lebt, nachts an der Ostkante

> „Wer — ach so. Sie. Sie haben heute andere Riemen, oder? Das klappert mehr.“
>
> „Pscht. Da. Hören Sie das? Das läuft über, das Wehr. Also wenn der Wind von unten kommt, sonst nicht.“
>
> „Und wenn es überläuft, dann kann es doch eigentlich nicht höher, oder? Ich hab da jetzt drei Nächte drüber
> nachgedacht. Meine Badewanne macht das auch.“
>
> „Aber sie schreibt ja jeden Tag eine höhere Zahl hin.“

**1. „Es steigt nicht mehr.“**

> „Also doch.“
>
> „Ich hab gemeint, ich hör schlecht. Ich hab mir schon Wachs aus den Ohren geholt, das war ganz schön viel.“
>
> „Dann sag ich ihr das. Nein. Sagen Sie's ihr. Nein, auch nicht.“

*Später:* Er steht nicht mehr mit dem Rücken zum Dorf. An der Wand der Pegelwartin hat jemand unter die letzte Zahl
klein dieselbe noch einmal geschrieben. *Gemerkt:* `bursche-weiss-es`.

**2. „Das ist der Bach.“** *(gelogen)*

> „Der Bach. Ja. Kann sein.“
>
> „Der ist aber da drüben.“ *Er zeigt hin und lässt den Arm wieder sinken.*

*Später:* Wenn etwas kommt, warnt er nicht mehr: „Ich hab was gehört. War wahrscheinlich nichts.“ *Gemerkt:*
`bursche-zweifelt`.

**3. „Was sagt der Wirt?“**

> „Der sagt, ich soll was trinken. Das sagt er aber zu allem.“

*Sofort:* Er geht mit Ihnen bis zur Wirtshaustür und kehrt dort um. *Später:* Neben seinem Posten steht ein Krug, voll. 1 und
2 bleiben offen, bis der Flussvater besiegt ist.

## 5. Die Alte

### `alte-die-vier` — nach `auftrag was-im-heft-steht` und `finde mulde-im-heu`, früh am Zaun

*Auf dem Pfosten liegt ein Blatt aus dem Heft, mit einem Kiesel beschwert. Sie hält den Finger auf eine Vier.*

> „Oben offen. Seine sind zu.“
>
> „Dienstag die erste. Seitdem neun.“

**1. „Der Bursche wartet auf seinen Bruder.“**

> „Dreiunddreißig also.“
>
> „Dem sagt man nichts. Sonst zwei weniger.“

*Sofort:* Sie faltet das Blatt und steckt es ein. *Später:* Sagt man es dem Burschen trotzdem, fragt er: „Weiß sie das?“ Bei Ja redet er
mit ihr nicht mehr, und abends setzt er sich um. *Gemerkt:* `alte-weiss-vom-bruder`.

**2. „Die ist von mir.“** *(gelogen)*

> *Sie hält Ihnen die Kreide hin.* „Eine Vier.“

*Sofort:* Schreiben Sie eine, ist sie geschlossen, denn so schreibt sie der Brachgänger im Heft. Sie zählt weiter.
*Später:* Unter dem Kiesel liegen zwei Zettel. *Gemerkt:* `alte-hat-probe`.

**3.** *Nichts sagen.*

> „Heute eine zehnte.“

*Sofort:* Sie macht einen Strich auf das Blatt. *Später:* Je Rast kommt einer dazu. Ist der Flussvater besiegt, ist das Blatt
fort und der Kiesel noch da.

**Braucht:** einen Halbsatz in `opferstock` („Die letzten Zahlen haben eine andere Vier, oben offen“). Eine zweite
Schrift im Heft steht als offener Punkt in Bewohner v1 §6, dort mit einer Sieben. Der Halbsatz wartet mit den übrigen
Texten auf Flos Urteil (A-80).

## 6. Der Abend im Saal — nach `regent flussvater`, erste Rast danach

Alle sechs sitzen im Saal, dazu die Pegelwartin. **Benannte Ausnahme:** Nach ihrer Station steht sie um diese Zeit im alten
Dorf, für diesen einen Abend kommt sie herauf. Es wird geredet, bis einer es sagt. Wer, entscheidet das Gedächtnis: der Erste in der Reihe
Wirt (`wirt-weiss-es`), Bursche (`bursche-weiss-es`), Schmiedin (`schmiedin-kennt-elf`), Förster (`foerster-geht-hin`).

**Vorher, immer:**

> **Wirt:** „Bier ist aus. Wer will noch eins?“
>
> **Förster:** „Die Hasen waren heut herunten. Alle. Man hat sie gar nicht gefragt.“
>
> **Bursche:** „Weil's trocken ist. Oder? Die gehen doch, wo's trocken ist.“
>
> **Schmiedin:** „Dein Stuhl wackelt.“
>
> **Bursche:** „Der wackelt schon immer.“
>
> **Schmiedin:** „Dann wackel nicht mit.“

**Dann genau einer:**

| Wer | Satz | Was folgt |
|---|---|---|
| Wirt | „Neunzehn Tage war das Wasser gleich hoch. Ich hab's gewusst. So, und jetzt trinkt.“ | Keiner trinkt. Die Pegelwartin steht auf und stellt ihr Glas zu den schmutzigen |
| Bursche | „Übergelaufen ist es! Schon seit — das hat man doch gehört! Habt ihr das nicht gehört?“ | Der Wirt: „Doch.“ |
| Schmiedin | „Ich hab ihr die Marke in die Mauer geschlagen. Die war nie nass.“ | Die Pegelwartin: „Die war schief.“ |
| Förster | „Unten am Hang war schon lang keine frische Fährte mehr. Da ist nichts mehr davongelaufen. Man hätt's sagen können.“ | Er fängt vom Holz an, und alle sind froh darum |
| niemand | *Der Wirt redet zehn Minuten über das Wetter. Die Pegelwartin sagt: „Morgen wird's schön.“* | Am nächsten Morgen steht keine neue Zahl an der Wand. Keiner erwähnt es |

Hat der Wirt `wirt-wartet`, sagt die Alte beim Gehen: „Neun Gläser. Acht Leute.“ Das neunte steht unter dem Mantel.

## 7. Alltag

Feste Tageszeiten mit Orten, die es gibt. Ein Gespräch ist nur dort möglich, wo es steht. Nichts davon läuft ab (D399).

| Wer | Früh | Tag | Abend | Nacht |
|---|---|---|---|---|
| Alte | Kirchhofzaun, zählt | Zaun, Rücken zur Sonne | beim Wirt am Ofen | am Zaun mit der Laterne, zählt |
| Bursche | schläft, die Schuhe an | läuft die Kante ab, bessert Zäune aus | kurz beim Wirt, dann Ostkante | Ostkante |
| Wirt | trägt Asche hinaus, schaut am Fenster nach der Stufe | wischt, flickt, schläft im Sitzen | Tresen | Kontrollgang zum Keller |
| Förster | Hangwald | Schnitzbock am Waldrand | beim Wirt, geht als Erster | Hofgruppe |
| Schmiedin | macht Feuer | Esse | Amboss, trinkt allein. Nur am Abend im Saal ist sie dabei | Werkstatt |

**Benannte Abweichung (D398):** Fünf Leute arbeiten im Bild so viel, wie ein kurzer Besuch zeigt. Essen, Waschen und Vieh
kommen nur in Sätzen vor.

## 8. Gedächtnis

Eine Zeile je Anlass, einmal gesagt, beim nächsten Treffen. Die neueste Tat gewinnt, höchstens eine Zeile je Besuch.

| Anlass | Alte | Bursche | Wirt | Förster | Schmiedin |
|---|---|---|---|---|---|
| zuletzt viel gereinigt | „Zwei am Zaun. Trocken.“ | „Da ist was an mir vorbei, ganz langsam. Ich hab ihm Platz gemacht.“ | „Vor der Tür steht ein Hase. Den koch ich nicht. Schauen Sie nicht so.“ | „Unten äst wieder was. Man geht jetzt halt leiser.“ | „Nichts zum Schärfen? Dann stehen Sie mir nicht im Licht.“ |
| zuletzt viel getötet | „Vier weniger.“ | „Das war ziemlich laut gestern. Also nicht Sie. Das andere.“ | „Fleisch nehm ich keins. Legen Sie's hinten hin.“ | „Der Hang ist still. Da redet man besser auch nicht.“ | „Bis zum Heft voll. Haben Sie die überhaupt einmal abgewischt?“ |
| nach fünf Rasten zurück | „Neun Tage.“ | „Ich hab gesagt, Sie kommen wieder! Fragen Sie den Wirt. Oder nein, der hat dagegen gewettet.“ | „Da sitzt jetzt der Bursche. Den schick ich weg, der hört eh nur sein Wehr.“ | „Der Schnee war schon einmal da. Haben Sie verpasst.“ | „Lebt noch. Und die Klinge?“ |
| tropfnass | „Von unten.“ | „Sie quatschen beim Gehen.“ | „Nicht auf die Bank! Da drüben, da tropft es eh vom Dach.“ | „Waren Sie schwimmen? Um die Zeit?“ | „Weg vom Eisen.“ |
| Flussvater getötet | „Die Frösche hören auf.“ | „Es ist so still. Hören Sie das? Also nichts, mein ich.“ | „Freibier gibt's nicht. Das ist schon das dritte, oder?“ | „Unten stinkt's. Das vergeht, sagt man.“ | „Was in dem geleuchtet hat: hergeben, bevor's kalt wird.“ |
| Flussvater gereinigt | „Einer mehr.“ | „Der schnauft noch, da unten. Ich hab die ganze Nacht gehorcht. Ganz langsam.“ | „Die einen wollen Ihnen einen ausgeben, die anderen nicht. Geht sich genau aus, Sie zahlen selber.“ | „Das Wasser ist wieder kalt. So wie sich's gehört.“ | „Der Kern ist kalt. Dann brauch ich doppelt so lang.“ |

Die Rastzahl der Alten („neun Tage“) muss aus dem Stand kommen. Der Satz mit dem Schnee gilt nur, wenn im Spiel Schnee lag,
sonst entfällt er.

## 9. Was der Unterbau dafür können muss

1. Bedingungen wie bei Aufträgen, dazu **ein** neuer Fall: „in Gespräch X wurde Y gewählt“. Mehr braucht keines der acht.
2. Merker im Spielstand als Liste von Kennungen. Alte Stände laden mit leerer Liste.
3. Folge an einem Ort: ein Gegenstand steht oder fehlt (Sandsäcke, Mantel, Zettel, Stangen). Das Aussehen gehört dem Mac.
4. „Offen bis Weltwende“: Antwort 3 verbraucht das Gespräch nicht.
5. Tageszeit und Rasten seit dem letzten Besuch als Bedingung für den Ton, nie für einen Verlust.

## 10. Prüfung

- **Stimmen:** Ein KI-Leser kannte nur Bestandstexte und bekam 55 gemischte Sätze ohne Namen. **42 von 55** hat er richtig
  zugeordnet. Verwechselt hat er vor allem kurze Sätze der Alten und der Schmiedin. Kein Mensch hat geprüft.
- **Sprache und Logik:** Ein zweiter KI-Leser fand 15 Stellen, darunter falsch gezählte Gläser, ein gehaltenes Werkstück am
  Schnitzbock und eine Alte, die mehr wusste, als sie konnte. Alle 15 sind überarbeitet, die neuen Sätze hat niemand mehr
  blind gelesen.
- **Offen:** Flos Urteil über den Ton (A-80), der Unterbau (Mac), zwei UNKLAR in §2 und §3.
