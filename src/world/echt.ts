/**
 * BRACHLAND — Schalter des Vertikalschnitts „so echt wie möglich“ (Stauwehr, 11.11.2026)
 *
 * Flo am 11.11.2026: „so realistisch, plastisch und echt wie möglich“. Alles, was dafür neu ist,
 * hängt zunächst an Schaltern, damit der erarbeitete Look daneben bitgleich bleibt und am M1 in
 * Bewegung verglichen werden kann (ADR-0005/0006). `?echt=1` schaltet alles zusammen ein,
 * die Einzelschalter erlauben den Vergleich Stück für Stück.
 */
import { SONNENSTAND_AN } from '../engine/physik.js';
import { waehleZielort } from '../spiel/zielort.js';
import { foerstervorlageAn } from '../spiel/region.js';
import { KANTEN } from './kantenglaettung.js';

const { parameter: suche, ort: zielort } = waehleZielort(typeof location === 'undefined' ? '' : location.search);
const an = (name: string) => suche.get(name) === '1';
/** D538: Gemeinsamer Weltstandard im regulären Spiel. Node-Werkzeuge wählen ihn ausdrücklich. */
export const WELTLOOK_AN = an('weltlook') ||
  (typeof window !== 'undefined' && window.location === globalThis.location && !zielort && suche.get('weltlook') !== '0');
const weltteil = (name: string) => WELTLOOK_AN && suche.get(name) !== '0';
export const WELTVERFALL_AN = weltteil('weltverfall');
/** D724: Programme, die sonst erst im Gang übersetzt werden, beim Laden zeichnen; `?programmvorlauf=0` zeigt die Hänger. */
export const WELTPROGRAMME_AN = weltteil('ortsvorlauf') && suche.get('programmvorlauf') !== '0';
/** D540: Der reguläre Weltstandard zeigt den Zustand Jahrzehnte nach dem Kollaps. */
export const KOLLAPS_AN = WELTVERFALL_AN && suche.get('kollaps') !== '0';
/** D1498–D1500: Gegründete Zugänge. Die Sichtseite der Laibungen gilt immer. */
/** D1859: Häuser wie gebaut: Spritzschutz am Wandfuß, Sockelkante, Stufe, Vordach mit Tragwerk, Standrohr (`?hausfuss=1`). Schaltet `hauszugang` und `tuerfrei` mit ein. */
export const HAUSFUSS_AN = suche.get('hausfuss') === '1';
export const HAUSZUGANG_AN = an('hauszugang') || (HAUSFUSS_AN && suche.get('hauszugang') !== '0');
/** Messhilfe für `tools/geometrie.ts`: `?hausheil=1` baut jedes Haus unbeschädigt, auch Ruinen aus `content/`. Trennt gewollte Löcher von Baufehlern. */
export const HAUS_HEIL = suche.get('hausheil') === '1';
export const GARTENVERFALL_AN = (WELTVERFALL_AN && suche.get('gartenverfall') !== '0') || an('gartenverfall');
export const WELTMOBILIAR_AN = (WELTVERFALL_AN && suche.get('weltmobiliar') !== '0') || an('weltmobiliar');
export const WELTKACHELN_AN = weltteil('kachelnachlauf');
export const WELTERDWEGE_AN = weltteil('erdwege');
export const WELTZIELBAU_AN = weltteil('lookfels');
/** D494: Ortsprofil im Spiel, abschaltbar für die historischen Bauvergleiche. */
export const ORTSHAUS_AN = suche.get('ortshaus') !== '0';
/** D741: Durchlicht der Gräser und klares Becken in der Felsmulde; `?felslaub=0` zeigt den Stand davor. */
export const FELSLAUB_AN = suche.get('felslaub') !== '0';
/** D746: Tageslicht nach den freigegebenen Zielbildern D373 und D386. Vorgabe seit D754 (Freigabe durch Flo, 22.12.2026); `?taglicht=0` zeigt den alten Goldnebel. */
export const TAGLICHT_AN = suche.get('taglicht') !== '0';
/** D744: Kronenkarten nach der mittleren Blattstellung beleuchtet, Verdeckung im Ortslicht nur einmal gezählt; `?kronenlicht=0` zeigt den Stand davor. */
export const KRONENLICHT_AN = suche.get('kronenlicht') !== '0';
/** D743: Verlassene Höfe und Vorgärten wachsen zu; `?hofnarbe=0` zeigt den kahlen Stand davor. */
export const HOFNARBE_AN = suche.get('hofnarbe') !== '0';
/** D747: Nesselherde, trockenes Gras und offene Erde an verlassenen Höfen. Vorgabe seit 02.01.2027 (Flo: „Die Bildverbesserungen können rein“); `?hofkraut=0` zeigt den Stand davor. */
export const HOFKRAUT_AN = suche.get('hofkraut') !== '0';
/** D1856: Auch die Hauswiese lässt den Antritt der Haustür frei, wo die Tür wirklich sitzt (`?tuerfrei=1`). */
export const TUERFREI_AN = suche.get('tuerfrei') === '1' || (HAUSFUSS_AN && suche.get('tuerfrei') !== '0');
/** D748: graugrüne Silberweide (`?weidenton=0` zeigt das alte satte Grün). */
export const WEIDENTON_AN = suche.get('weidenton') !== '0';
/** D742: Feinzeichnung im gebackenen Ortsboden; `?bodenfein=0` zeigt den Stand davor. */
export const BODENFEIN_AN = suche.get('bodenfein') !== '0';
/** D741: Bildschirm-Verdeckung lässt besonnte Flächen in Ruhe; `?aolicht=0` zeigt den Stand davor. */
export const AO_LICHT_AN = suche.get('aolicht') !== '0';
/** D752: Winkelhäuser tragen je Flügel ein Dach statt eines Rechtecks über freiem Boden; `?winkeldach=0` zeigt den Stand davor. */
export const WINKELDACH_AN = suche.get('winkeldach') !== '0';
/** D753: Rinne, Fallrohr, Sparren- und Pfettenköpfe sowie Laube an Winkelhäusern. Vorgabe aus, bis Flo den Vergleich gesehen hat (Bildregel); `?winkeldetail=1` zeigt sie. */
export const WINKELDETAIL_AN = suche.get('winkeldetail') === '1' || suche.get('hausausbau') === '1';
/** D759: Dachfarbe, Putz, Läden, Fenstertiefe und Nahschicht der Dorfhäuser. Vorgabe aus, bis Flo den Vergleich gesehen hat (Bildregel); `?hausausbau=1` zeigt es. */
export const HAUSAUSBAU_AN = suche.get('hausausbau') === '1';
/** D1410: Hof des Dorfwirtshauses nach Zielbild, Haus aus dem Altbau-Baukasten. Vorgabe seit D1834; `?wirtshof=0` zeigt den Stand davor. */
export const WIRTSHOF_AN = suche.get('wirtshof') !== '0';
/** D1414: Umgebungsverdeckung liest Ort und Tiefe am selben Bildpunkt und zählt nur, was über der Fläche liegt. `?aoebene=0` zeigt den Stand davor. */
export const AO_EBENE_AN = suche.get('aoebene') !== '0';
/** D1430: Torfstadel am Filzenrand nach Zielbild, bei Dämmerung mit Laterne, Bodennebel und Pfützen. Vorgabe an seit der Freigabe vom 26.12.2026; `?torfstadel=0` zeigt den Stand davor. Einzeln abschaltbar zum Messen: `torfnebel=0`, `torfpfuetzen=0`, `torflaterne=0`. */
export const TORFSTADEL_AN = suche.get('torfstadel') !== '0';
export const TORFNEBEL_AN = TORFSTADEL_AN && suche.get('torfnebel') !== '0';
export const TORFPFUETZEN_AN = TORFSTADEL_AN && suche.get('torfpfuetzen') !== '0';
export const TORFLATERNE_AN = TORFSTADEL_AN && suche.get('torflaterne') !== '0';
/** D1420: Hofzufahrt an der oberen Milbinger Straße nach Zielbild. Vorgabe seit 02.01.2027 (Flo: „Hofzufahrt kann rein“); `?milbingerhof=0` zeigt den Stand davor. */
export const MILBINGERHOF_AN = suche.get('milbingerhof') !== '0';
/** D1461: Bergwiese nach Zielbild: dichtere, ungleich hohe Narbe, Boden im Ton der Halme, Rispen, Altgras und Blüten in Gruppen, Pfad aus festgetretener Erde. Vorgabe an seit der Freigabe vom 26.12.2026; `?bergwiese=0` zeigt den Stand davor. */
export const BERGWIESE_AN = suche.get('bergwiese') !== '0';
/** D1535–D1542: Fließender Übergang in Bewegung und Halme bis in die Ferne. Vorgabe seit der Freigabe vom 27.12.2026; `?grasfluss=0&grasfern=0` zeigt den Stand davor. */
export { LIEGEGRAS_AN } from '../spiel/liegende.js';
export const GRASFLUSS_AN = suche.get('grasfluss') !== '0';
export const GRASFERN_AN = suche.get('grasfern') !== '0';
/** D1434: Moospolster und Halme auf dem Stadeldach; `dachbewuchs=0` lässt nur die Moosfarbe. */
export const DACHBEWUCHS_AN = TORFSTADEL_AN && suche.get('dachbewuchs') !== '0';
/** D1091: Dächer in Ziegelfarben statt im Dunststich des Luftbilds. Fehlerbehebung, Vorgabe an; `?dachfarbe=0` zeigt vorher. */
export const DACHFARBE_AN = HAUSAUSBAU_AN || suche.get('dachfarbe') !== '0';
/** D1093: Wiesengras auf Lichtungen und Wiesen, die im Geländeraster als Wald oder Gebüsch stehen, und im Dorf. Vorgabe seit 02.01.2027 (Flo: „Die Bildverbesserungen können rein“); `?lichtungsgras=0` zeigt den Stand davor. */
export const LICHTUNGSGRAS_AN = suche.get('lichtungsgras') !== '0';
/** D1092: Falllaub liegt nur, wo Bäume in der Nähe stehen. Fehlerbehebung, Vorgabe an; `?laubfern=1` zeigt vorher. */
export const LAUB_NUR_AM_BAUM = suche.get('laubfern') !== '1';
/** D1081: Straßenband über Kuppen fein geteilt, erdige Uferböschung am Bachplatz. Beides mit dem Stück, das Band auch mit dem Hausausbau. */
/** D1636–D1645: Wildbach mit elf Stufen im Œntal. Vorgabe seit der Freigabe vom 27.12.2026; `?wildbach=0` zeigt den Stand davor. */
export const wildbachAn = (parameter: URLSearchParams) => parameter.get('wildbach') !== '0';
export const WILDBACH_AN = wildbachAn(suche);
export const BACHPLATZ_AN = suche.get('stueck') === '1';
/** D1083: Triebe am Waldboden lassen Licht durch, der Bodenscan läuft in der Ferne in seinen Mittelton aus statt Rippen zu zeigen. Vorgabe seit 02.01.2027 (Flo: „Die Bildverbesserungen können rein“); `?bodenlicht=0` zeigt den Stand davor. */
/** D1089: Nur der Lichtfehler der stehenden Bodenpflanzen aus D1083, als Fehlerbehebung Vorgabe an; `?bodenlicht=0` zeigt ihn. */
export const PFLANZENLICHT_AN = suche.get('bodenlicht') !== '0';
export const BODENLICHT_AN = suche.get('bodenlicht') !== '0';
/** D1085: Blumen als wirkliche Wiesenpflanzen statt Kegel auf Stäben. Vorgabe aus, bis Flo den Vergleich gesehen hat (Bildregel); `?feldblumen=1` zeigt es (im Stück an). */
export const FELDBLUMEN_AN = suche.get('feldblumen') === '1' || BACHPLATZ_AN && suche.get('feldblumen') !== '0';
/** D1088: Etwa jedes sechste Dorfhaus trägt Efeu über eine Hausecke, wie im Zielbild. Hängt an `?hausausbau=1` (Vorgabe aus, Bildregel); `?hausefeu=0` nimmt ihn dort weg. */
export const HAUSEFEU_AN = suche.get('hausefeu') === '1' || HAUSAUSBAU_AN && suche.get('hausefeu') !== '0';
/** D1086: Befestigte Wege enden an einer gebrochenen Kante mit Splitt, daneben steht niedriges Trittgras statt 60 cm kahlem Boden; flacher Schutt unter 25° trägt Magerrasen. Vorgabe aus, bis Flo den Vergleich gesehen hat (Bildregel); `?wegsaum=1` zeigt es (im Stück an). */
export const WEGSAUM_AN = suche.get('wegsaum') === '1' || BACHPLATZ_AN && suche.get('wegsaum') !== '0';
/** D1082: Die Wasserkante läuft bis ans Ufer statt frei über dem Boden zu enden. Vorgabe aus, bis Flo den Vergleich gesehen hat (Bildregel); `?uferschluss=1` zeigt es. */
export const UFERSCHLUSS_AN = BACHPLATZ_AN || suche.get('uferschluss') === '1';
export const BANDSCHMIEGE_AN = BACHPLATZ_AN || HAUSAUSBAU_AN;
/** D751: Kirchen mit Schiff und Turm statt eines Dachs bis zur Turmspitze, Dächer höchstens 50° steil; `?kirchen=0` zeigt den Stand davor. */
export const KIRCHEN_AN = suche.get('kirchen') !== '0';
/** D750: Hofboden trägt hinter dem Halmring den Ton des Altgrases, vor der Wand liegt ein dunkler Traufstreifen; Vorgabe aus, bis Flo den Vergleich gesehen hat (Bildregel); `?hofferne=1` zeigt es. */
export const HOFFERNE_AN = suche.get('hofferne') === '1' || HAUSAUSBAU_AN && suche.get('hofferne') !== '0';
/** D740: Grundstück und Sockel gemeinsam geformt; `hausplanum=0` zeigt den Haussitz bis D712. */
export const HAUSPLANUM_AN = suche.get('hausplanum') !== '0';
export const BOESCHUNG_AN = an('boeschung');
/** Gesteinslagen am Nahhang und Felsflanken im Fernrelief. */
export const GELAENDEBILD_AN = weltteil('gelaendebild') || an('gelaendebild');
/** Scans auslassen, wenn die Gewichte sie sicher verdecken. */
export const BODENSCAN_AN = weltteil('bodenscan') || an('bodenscan');
export const BODENVERBUND_AN = suche.get('bodenverbund') !== '0';
export const WEHRUFER_AN = zielort?.id === 'stauwehr' && suche.get('wehrufer') !== '0';

/** Setzungen für die deckende Liste. Bei gleichem Gruppenrang sortiert three nach
 * Netzrang, Material-ID, Materialvariante und erst dann nach Tiefe der Hüllkugel.
 * Rang 0 umfasst u. a. Nahgras, Kraut, Laub und Baumkarten. Die Transparenz folgt separat. */
export function zeichenfolge(parameter: URLSearchParams, wehrufer: boolean) {
  const horizont = parameter.get('horizontende') === '1';
  const gras = parameter.get('grasringe') === '1';
  return {
    // D1480: Boden nach dem Bewuchs. Der mischende Straßenkörper folgt einen Rang später.
    boden: parameter.get('bodenende') === '0' ? 0 : 500,
    // D1490: Zwischenland vor Fernring, Himmelskugel auf der hinteren Ebene zuletzt.
    zwischenland: horizont ? 900 : -499,
    fernland: horizont ? 901 : -500,
    himmel: horizont || (wehrufer && parameter.get('himmelspaet') !== '0') ? 1000 : -1000,
    // D1491: Nahgras bleibt bei 0. Alpha-Test und Deckung aus Alpha können
    // das frühe Verwerfen beim nächsten Ring einschränken.
    fernkraut: gras ? 4 : 0,
    teppich: gras ? 5 : 0,
    ferngras: gras ? 6 : 0,
    // D1492: Hauskacheln nach den Pflanzen mit Rang 0 bis 2, vor D1491.
    haus: parameter.get('hausspaet') === '1' ? 3 : 0,
  } as const;
}
export const ZEICHENFOLGE = zeichenfolge(suche, WEHRUFER_AN);
export const BODEN_ENDE = ZEICHENFOLGE.boden;

/** Lichte Wegböschungen der regulären Welt sowie im Stauwehrprofil. */
export const HANGWIESE_AN = (WELTLOOK_AN || WEHRUFER_AN) && suche.get('hangwiese') !== '0';
export const WEGBRACHE_AN = KOLLAPS_AN || (WEHRUFER_AN && HANGWIESE_AN && suche.get('kollaps') !== '0');
export const WEHRBETT_AN = (WEHRUFER_AN || WELTLOOK_AN) && suche.get('wehrbett') !== '0';
/**
 * D1361, D1365: Der grosse Flussvater im Staubecken ist Vorgabe (Flo, 26.12.2026). `?staubecken=0` zeigt den alten Bach mit dem alten Tier, `?tierfein=0`
 * das alte Tier im Becken. In `vite.config.ts` steht die Datei `flussvater-fein` deshalb im Vorratsspeicher (`tests/grosserwels.test.ts` prüft beides zusammen).
 * Wolf, Spürfuchs und Molch hängen weiter allein an `?tierfein=1`.
 */
export const WELSVORGABE = true as boolean;
/** D1028: Der Flussvater staut beide Bacharme. */
export const STAUBECKEN_AN = WEHRBETT_AN && (an('staubecken') || WELSVORGABE && suche.get('staubecken') !== '0');
/** D1361: Feine Fassung des Flussvaters. Ohne Staubecken kommt sie nur mit `?tierfein=1`, im alten Bach bliebe sie sonst zu gross für das Wasser. */
export const WELSFEIN = an('tierfein') || STAUBECKEN_AN && WELSVORGABE && suche.get('tierfein') !== '0';
/** D1313: Die feine Fassung im Staubecken ist 15 m lang, Rinne und Kolk sind für sie gegraben. */
export const GROSSER_WELS = STAUBECKEN_AN && WELSFEIN;
/** D1366 (`?flut=1`, Rohfassung): Der Flussvater staut nicht einen Teich, sondern den Talboden am Wehr (Flo, 26.12.2026: „alles ist überschwemmt“). */
export const FLUT_AN = GROSSER_WELS && an('flut');
/** D1780: Betonwehr am Riegel der Flut; `?wehr=0` zeigt den Stand davor, nur den Verhau aus Bäumen. */
export const WEHRBAU_AN = suche.get('wehr') !== '0';
/** D1786 (`?wehrziel=1`): das Betonwehr nach seinen zwei Zielbildern (D1785). Vorgabe aus, Freigabe durch Flo. */
export const WEHRZIEL_AN = FLUT_AN && WEHRBAU_AN && an('wehrziel');
/** D1781 (`?welslang=1`): der Flussvater als langes Tier, verwachsen mit dem Betonwehr. */
export const WELSLANG_AN = FLUT_AN && WEHRBAU_AN && an('welslang');
/** D1787 (`?flutkampf=1`, nur mit `welslang` und `wehrziel`): Kampfablauf am Flussvater, schwarzes Wasser in Phase 2, Lampen, Sirene und Sog in Phase 3. */
export const FLUTKAMPF_AN = WELSLANG_AN && WEHRZIEL_AN && an('flutkampf');
export const WEHRWALD_AN = zielort?.id === 'stauwehr' && an('wehrwald');
export const WALDWUCHS_AN = weltteil('waldwuchs') || an('waldwuchs');

/**
 * Malerischer Look (D269): `?malerei=1` = `?echt=1` plus Pinsel und Malfilter. Anlass: Reel
 * „oil-paint“ (patch.gg/blendi, three.js r186, WebGL2) vom 12.11.2026 und Flos „ne A“ — Realismus
 * allein ist dem Film nicht gewachsen, ein gemalter Look verzeiht Flimmern und fehlende Mikrodetails.
 * Einzeln: `?echt=1&pinsel=1` (nur B), `?echt=1&kuwahara=1` (nur C), oder `?malerei=1&pinsel=0`.
 */
export const MALEREI = an('malerei');
/** D299: Vegetationsprobe am Scan-Hof; eigener, zurückschaltbarer Vergleich. */
export const HOF_GRUEN_AN = an('hofgruen');
/** D302: dieselbe sparsame Strauchform auch in der Fernverwaltung; Rückfall `strauchweit=0`. */
export const HOF_STRAUCH_WEIT = HOF_GRUEN_AN && suche.get('strauchweit') !== '0';
/** D300: abgestufte Blattkanten im MSAA-Ziel; `blattruhe=0` erhält den D299-Gegenlauf. */
export const BLATTRUHE_AN = HOF_GRUEN_AN && suche.get('blattruhe') !== '0';
/** D301: kontinuierliche AO-Flächen statt Normalen über Blatt-/Himmel-Tiefensprünge. */
export const BLATTVERLAUF_AN = (BLATTRUHE_AN || ((an('hofbau') || weltteil('hofbau')) && suche.get('blattruhe') !== '0')) && suche.get('blattverlauf') !== '0';
/** D304: Bauteile auf den örtlichen Hofverbund übertragen; D303 bleibt separat abrufbar. */
export const HOF_HAEUSER_AN = HOF_GRUEN_AN && an('hofhaeuser');
/** D307: örtliche Bodenmischung, Zugänge und Geländekontakt; Rückfall hofboden=0. */
export const HOF_BODEN_AN = HOF_HAEUSER_AN && an('hofboden');
/** D312: separater Vergleich für den verwachsenen Hofverbund. */
export const HOF_VERFALL_AN = HOF_HAEUSER_AN && an('hofverfall') && suche.get('bau') !== '0';
/** D313: von Hand geführter Efeu am beschädigten Referenzhaus. */
export const HOF_RANKE_AN = HOF_VERFALL_AN && an('hofranke');
/** D314: Einsturzspur an derselben Referenzruine. */
export const HOF_RUINE_AN = HOF_RANKE_AN && an('hofruine');
/** D316: abgesacktes Dach und durchgehende Einsturzspur an Haus 308. */
export const HOF_EINSTURZ_AN = HOF_RUINE_AN && an('hofeinsturz');
/** D317: Zielbildfassung von Haus 308. */
export const HOF_ZIEL_AN = HOF_EINSTURZ_AN && an('hofziel');
/** D318: weiter ausgearbeitete Schindelruine und dichterer Eckbewuchs. */
export const HOF_DACHBRUCH_AN = HOF_ZIEL_AN && an('hofdachbruch');
/** D319: weiche Sonnenschatten und indirekte Aufhellung am Referenzhof. */
export const HOF_LICHT_AN = HOF_DACHBRUCH_AN && an('hoflicht') && suche.get('stimmung') === 'hofdachbruch';
/** D320: zusammenhängende Zielbildfassung des Hauses und seines Vorfelds. */
export const HOF_ZIELTREUE_AN = HOF_LICHT_AN && an('zieltreue');
/** D321: abgestufte Schäden zwischen Dach, Fassade und Bewuchs an Haus 308. */
export const HOF_VERFALLVERLAUF_AN = HOF_ZIELTREUE_AN && an('verfallverlauf');
/** D322: Alterung aus Bauform, Exposition und Nutzung im spielbaren Ausschnitt. */
export const HOF_ORTSALTERUNG_AN = HOF_VERFALLVERLAUF_AN && an('ortsalterung');
/** D329: drei Nutzungszustände der Satteldachhäuser an der Weststraße. */
export const WESTVERFALL_AN = weltteil('westverfall') || (HOF_ORTSALTERUNG_AN && an('westverfall'));
/** D330: Detailmaterialien und konstruktive Tiefe für die Häuser der Weststraße. */
export const WESTDETAIL_AN = WESTVERFALL_AN && an('westdetail');
/** D331: maßstäbliche Dachkörper im Weststraßen-Ausschnitt. */
export const WESTDACH_AN = WESTDETAIL_AN && an('westdach');
/** D335: regionaler Fassadenbaukasten an Gebäuden mit Nutzungsprofil. */
export const WESTFASSADE_AN = WESTDACH_AN && an('westfassade');
/** D336: Bauwerks- und Vegetationsanschlüsse am westlichen Wohnweg. */
export const WESTANSCHLUSS_AN = WESTFASSADE_AN && an('westanschluss');
/** D337: untexturierte Geometrieprobe des vermessenen Straßenzugs. */
export const WOHNWEGQUERSCHNITT_AN = weltteil('wohnwegquerschnitt') || (WESTANSCHLUSS_AN && an('wohnwegquerschnitt'));
/** D338: Material- und Saumprobe am vermessenen Wohnweg. */
export const MILBINGERBELAG_AN = WOHNWEGQUERSCHNITT_AN && (weltteil('milbingerbelag') || an('milbingerbelag'));
/** D339: eigenständiger Schotterbelag und Flankenbewuchs für ausgewählte Zufahrten. */
export const MILBINGEROBEN_AN = MILBINGERBELAG_AN && (weltteil('milbingeroben') || an('milbingeroben'));
/** D340: vermessene Proportionen und die Scan-Wiese im Milbinger Straßenraum. */
export const MILBINGERMASSE_AN = MILBINGEROBEN_AN && (weltteil('milbingermasse') || an('milbingermasse'));
/** D341: räumliche Dachkanten, örtliche Materialalterung und Straßenrand. */
export const MILBINGERDETAIL_AN = MILBINGERMASSE_AN && (weltteil('milbingerdetail') || an('milbingerdetail'));
/** D342: hangfolgende Sockel und durchgehender Bodenanschluss am Milbinger Wohnweg. */
export const MILBINGERBODEN_AN = MILBINGERDETAIL_AN && (weltteil('milbingerboden') || an('milbingerboden'));
/** D343: örtliches Tageslicht, Baumkulisse und Materialprobe der Spielfigur. */
export const MILBINGERLICHT_AN = MILBINGERBODEN_AN && an('milbingerlicht');
/** D344: D343-Tageslicht für den direkten Vergleich zur Wolkendecke. */
export const MILBINGERKLAR_AN = an('milbingerklar');
/** D1721: Licht der Blender-Vorlage um die Vorlagenhäuser. `?siedlungslicht=0` zeigt die Tagesstimmung. */
export const SIEDLUNGSLICHT_AN = suche.get('siedlungslicht') !== '0';
/** D1784: Der Rahmen am Reihenende gilt nur mit `?musterhaus=2`. Das Försterhaus der Vorgabe ändert dort nichts. */
export const SIEDLUNGSRAHMEN_AN = suche.get('musterhaus') === '2';
/** D1761: Försterhaus aus der Blender-Vorlage (`tools/ort/foersterhaus.json`), Vorgabe seit D1784, `?foerstervorlage=0` zeigt den Stand davor. */
export const FOERSTERVORLAGE_AN = foerstervorlageAn(suche.toString());
/** D345: DGM1-Fernrelief. Der Nullschalter erhält die D344-Kulisse für den Vergleich. */
export const MILBINGERFERN_AN = MILBINGERLICHT_AN && suche.get('milbingerfern') !== '0';
/**
 * D349: DGM1-Ring um die ganze Region statt nur des Südhangs. `fernring=0` zeigt D345.
 * D351: `fernring=1` schaltet den Ring auch ohne Milbinger Kette zu (Fahlmoos, übriges Œntal).
 */
export const FERNRING_AN = (MILBINGERFERN_AN && suche.get('fernring') !== '0') || weltteil('fernring') || an('fernring');
/** D350: Ring jenseits 1 km Ringtiefe mit halber Linienzahl. `fernhalb=0` zeigt den vollen Ring. */
export const FERNHALB_AN = FERNRING_AN && suche.get('fernhalb') !== '0';
/** D358: Efeu als gebackene Karten in echter Blattgrösse; Einzelblätter nur noch am Rand. D359: Vorgabe, `efeukarten=0` zeigt D354. */
export const EFEUKARTEN_AN = suche.get('efeukarten') !== '0';
/**
 * D365: Parallax Occlusion Mapping an den Hauswänden (`hauspom.ts`) — Fugen, Feldstein, Brettfugen und Ziegelkanten
 * mit Tiefe statt flach aufgedruckt, nur im Nahbereich (bis 25 m). Wirkt, wo Hausscans liegen (`?haus=1`/`?echt=1`).
 * Vorgabe an; `pom=0` zeigt den Stand davor.
 */
export const POM_AN = suche.get('pom') !== '0';
/** D559: Parallax Occlusion Mapping am Boden (`bodenpom.ts`), Schutt/Laub/Erde im Nahbereich; `bodenpom=0` zeigt den Stand davor. */
export const BODEN_POM_AN = POM_AN && suche.get('bodenpom') !== '0';
/** D563: Eigenschatten im Boden-Relief (`bodenpom.ts`). Vorgabe aus: Bei 2–6 cm Relief und Sonne über ~20° fällt er
 * kaum ins Gewicht (Messlauf D563); `pomschatten=1` schaltet ihn ein. */
export const BODEN_POM_SCHATTEN_AN = BODEN_POM_AN && suche.get('pomschatten') === '1';
/** D564: Relief am Fels (`bodenpom.ts`, `FELS_POM`); `felspom=0` zeigt den Stand davor. */
export const FELS_POM_AN = POM_AN && suche.get('felspom') !== '0';
/** D363: Gebäude aus `content/hofbauten.json` als Hof-Baukasten-Modell (Blender, D360) statt des erzeugten Hauses. */
export const HOFBAU_AN = weltteil('hofbau') || an('hofbau');
/** D361: Bodenstreu als gebackene Karten (Laub, Nadeln, Kies, Zweige) um die Spielfigur; `streu=0` schaltet ab. */
export const STREU_AN = suche.get('streu') !== '0';
/** D366: Bodenpflanzen (Sauerklee, Waldmeister, Moos, Brombeere, Jungwuchs) als gebackene Karten; `boden=0` schaltet ab. */
export const BODEN_AN = suche.get('boden') !== '0';
/** D346: ausgebrochener Gehwegrand und zusammenhängende Verwitterung am Milbinger Weg. */
export const MILBINGERRAND_AN = MILBINGERBODEN_AN && (weltteil('milbingerrand') || an('milbingerrand'));
/** D347: Materialtiefe und fortgeschrittene Übernahme an der Milbinger Straße. */
export const MILBINGERSUBSTANZ_AN = MILBINGERRAND_AN && (weltteil('milbingersubstanz') || an('milbingersubstanz'));
/** D348: zusammenhängender Belag, Farbreste und Straßenrand in Milbinger. */
export const MILBINGERFINALE_AN = MILBINGERSUBSTANZ_AN && (weltteil('milbingerfinale') || an('milbingerfinale'));
/** D333: quellenbasierte Straßenausstattung und begehbarer Verfall. */
export const STRASSENVERFALL_AN = weltteil('strassenverfall') || an('strassenverfall');
/** D334: am Luftbild gemessene Breiten und Markierungen. */
export const STRASSENPROFIL_AN = STRASSENVERFALL_AN && (weltteil('strassenprofil') || an('strassenprofil'));
/** D323: Dachkontur und Baumgruppen für das Zielbild am Hof. */
export const HOF_SILHOUETTE_AN = HOF_ORTSALTERUNG_AN && an('hofsilhouette');
/** D323: unveränderte Prop-Fernanker wiederverwenden und Klanggraph bei Bedarf aufbauen. */
export const HOF_BILDRUHE_AN = HOF_ORTSALTERUNG_AN && an('bildruhe');
/** D324: denselben Hof mit räumlich begrenzter Grasarbeit und vorbereiteten Nahbaumdaten zeichnen. */
export const HOF_BILDTAKT_AN = HOF_SILHOUETTE_AN && HOF_BILDRUHE_AN && an('bildtakt');
/** D326: getrennte Haus- und Gartenpuffer, indiziertes Gelände und erst gefüllte Instanzgruppen zeichnen. */
export const HOF_BILDFLUSS_AN = HOF_BILDTAKT_AN && an('bildfluss');
/** D327: Geländekacheln und sichtbare Aufsätze gemeinsam, in kleinen Arbeitsschritten wechseln. */
export const HOF_KACHELNACHLAUF_AN = HOF_BILDFLUSS_AN && an('kachelnachlauf');
/** D328: Gruppenwechsel mit vorbereiteten Baumformen und geteilten Kopien. Rückfall mit bildspitzen=0. */
export const HOF_BILDSPITZEN_AN = HOF_KACHELNACHLAUF_AN && suche.get('bildspitzen') !== '0';
/** D308: kürzeres, fleckiges Hofgras und freie Trittplatten. */
export const HOF_GRAS_AN = HOF_BODEN_AN && an('hofgras');
/** D306: räumliche Brüstung und getrennte bepflanzte Kästen am Hof. */
export const HOF_LAUBEN_AN = HOF_HAEUSER_AN && an('hoflauben');
/** D305: identische Haus-/Gartenecken einmal speichern; Rückfall auf D304 mit hauskompakt=0. */
export const HAUS_KOMPAKT_AN = HOF_HAEUSER_AN && suche.get('hauskompakt') !== '0';
/** Getrennte Diagnose für das Auslassen vollständig überschriebener Shaderarbeit. */
export const HAUS_SHADER_SPAR_AN = HAUS_KOMPAKT_AN && suche.get('hausshader') !== '0';
/** D303: nur das ausgewählte Hofhaus, expliziter Vorher/Nachher-Schalter. */
export const REFERENZHAUS_AN = HOF_GRUEN_AN && an('referenzhaus');
export const HOF_AN = an('scanhof') || HOF_GRUEN_AN;
/**
 * A-Frame-Darstellung (D433, ADR-0018, Rezept aus `tools/stilframes.py` Stil `aframe`): `?aframe=1` = `?echt=1`
 * plus tiefengewichteter Malfilter (nah unberührt, Ferne/Kronen/Himmel zu Flächen) und Temperaturtrennung
 * (Schatten kühl, Licht warm) nach der Tonwertkurve. Ersetzt den globalen Filter aus D269 nicht, steht daneben.
 */
export const AFRAME_AN = an('aframe');
/** D446: Look-Durchgang Felsmulde nach dem Messbild D445 — Rahmenkronen (`scenes/Rahmenkronen.tsx`); mit `?stimmung=zielbildfels`. */
export const LOOK_FELS_AN = an('lookfels');
/** D560: Volumennebel mit Lichtbahnen über der Felsmulde (`volumennebel.ts`); `volnebel=0` zeigt den Stand davor. */
export const VOLUMENNEBEL_AN = suche.get('volnebel') !== '0';
/** D561: Dichtefaktor des Spiel-Dunsts gegenüber dem Zielbild (Vorgabe in `volumennebel.ts`); `dunst=1` zeigt Zielbild-Dichte. */
export const DUNST_FAKTOR_URL = Number(suche.get('dunst')) > 0 ? Number(suche.get('dunst')) : null;
/** D481: gestaffelte Geländewechsel und Vorbereitung für den Gang aus der Felsmulde. */
export const FELS_BILDTAKT_AN = LOOK_FELS_AN && suche.get('felstakt') !== '0';
/** Gemeinsame Arbeit für ortsfeste Pflanzen und ihre Sichtprüfung auf begehbaren Ortsrouten. */
export const ORTS_BILDTAKT_AN = FELS_BILDTAKT_AN || an('ortstakt');
/** D730: Bewohner, Bodenkacheln und Hausgruppen einzeln auf Sicht prüfen, `teilsicht=1` auch im normalen Spiel. Keine
 * Vorgabe: An der Felsmulde kein Gewinn im Median, dafür zweimal längere Spitzen (p95 54 → 65 ms). */
export const TEILSICHT_AN = ORTS_BILDTAKT_AN || (WELTLOOK_AN && suche.get('teilsicht') === '1');
/** Scan-Kronen nur in der Zielbild-Felsmulde. 0 zeigt D475 (Rahmenkarten), 1 D478, 2 die Büschel D480. */
const scanStufe = suche.get('scanbaeume') ?? '2';
const gebackeneKronen = LOOK_FELS_AN || WELTZIELBAU_AN;
export const SCAN_BUESCHEL_AN = gebackeneKronen && scanStufe === '2';
/** D755: Mauern, Moos und Felsen der Felsmulde nach dem Zielbild. Vorgabe aus (Bildregel); `?muldenstoff=1`. */
export const MULDENSTOFF_AN = suche.get('muldenstoff') === '1';
/** D1087: Rückstrahlung besonnter Mauern zu jeder Tageszeit statt nur beim Sonnenstand des Zielbilds. Vorgabe seit 02.01.2027 (Flo: „Die Bildverbesserungen können rein“); `?rueckstrahl=0` zeigt den Stand davor. */
export const RUECKSTRAHL_AN = suche.get('rueckstrahl') !== '0';
/** D757: Kaustik im Felsmuldenbecken und nasse Ufersteine. Vorgabe seit 02.01.2027 (Flo: „Die Bildverbesserungen können rein“); `?uferlicht=0` zeigt den Stand davor. */
export const UFERLICHT_AN = suche.get('uferlicht') !== '0';
/** D758: Sonne und Mond auf ihrer wirklichen Bahn. Fehlerbehebung, deshalb Vorgabe an; `?sonnenlauf=0` zeigt die alten Punkte. */
export const SONNENLAUF_AN = SONNENSTAND_AN || typeof location === 'undefined' || new URLSearchParams(location.search).get('sonnenlauf') !== '0';
/** D758: Nebelmorgen am Morgen statt um 12:30 Uhr, dafür Mittag und Nachmittag. Von Flo freigegeben, Vorgabe an; `?mittag=0` und das alte Licht `?taglicht=0` zeigen vorher. */
export const MITTAG_AN = TAGLICHT_AN && suche.get('mittag') !== '0';
/** D1068: Mittags kommen Horizont, Dunst und Himmelslicht aus der Rechnung für klare Luft statt vom Goldnebel. Vorgabe aus (Bildregel); `?klarluft=1`. */
export const KLARLUFT_AN = MITTAG_AN && suche.get('klarluft') === '1';
/** D1561: blauer Tageshimmel, von Flo am 27.12.2026 freigegeben, Vorgabe an; `?mittagshimmel=0` zeigt vorher. Nur der reguläre Tageslauf D758. Feste Lichtproben und der Moornebel behalten ihren Himmel. */
export const MITTAGSHIMMEL_AN = suche.get('mittagshimmel') !== '0' && MITTAG_AN && SONNENLAUF_AN && !SONNENSTAND_AN
  && !KLARLUFT_AN && !HOF_ZIELTREUE_AN && !suche.has('stimmung') && !zielort
  && suche.get('region')?.trim().toLowerCase() !== 'fahlmoos' && suche.get('himmel') !== 'physik' && !an('takram');
/**
 * D1071: Laub lässt auch Himmelslicht durch (`windmaterial.ts`). Bisher zog der Durchlass dem Fülllicht bis zu 45 % ab, nur Sonnenlicht
 * kam auf der Rückseite wieder an. Ändert jede Krone zu jeder Tageszeit, deshalb Vorgabe aus (Bildregel); `?laubhimmel=1`.
 */
export const LAUBHIMMEL_AN = suche.get('laubhimmel') === '1';
/** D1072: Die Belichtung stellt sich am klaren Mittag im Schatten träge bis 1,4-fach auf (`scenes/schattenblick.ts`). Vorgabe aus (Bildregel); `?schattenblick=1`. */
export const SCHATTENBLICK_AN = suche.get('schattenblick') === '1';
/** D1730: Bewuchs am Reihenhaus 1018 mit den Stoffen und der Himmelsöffnung der Blender-Vorlage (`reihengarten.ts`). Seit D1784 Vorgabe,
 * sobald das Reihenhaus selbst steht (`?musterhaus=2&reihenende=1`), `?vorlagelaub=0` zeigt den Stand davor. Ohne das Haus bleiben die Laubkarten der Region gleich. */
export const VORLAGELAUB_AN = suche.get('vorlagelaub') === '1' ||
  (suche.get('musterhaus') === '2' && an('reihenende') && suche.get('vorlagelaub') !== '0');
/** D1732: Rinde der Regionsbäume ab 14 m mit einem statt vier Kartenzugriffen (`windmaterial.ts`). Vorgabe an seit der Abnahme vom 31.12.2026; `?rindespar=0` zeigt vorher. */
export const RINDESPAR_AN = suche.get('rindespar') !== '0';
/** D755: Haufenwolken mit Sonnenseite und Schattenbauch, Blau dazwischen. Vorgabe seit 02.01.2027 (Flo: „Die Bildverbesserungen können rein“); `?haufenwolken=0` zeigt den Stand davor. */
export const HAUFENWOLKEN_AN = suche.get('haufenwolken') !== '0';
/** D755: dichte, bewegte Kronen aus Zweigkarten statt 115 Büschelkarten je Baum. Vorgabe aus (Bildregel); `?kronendicht=1`. */
export const KRONENDICHT_AN = SCAN_BUESCHEL_AN && suche.get('kronendicht') === '1';
export const SCAN_BAEUME_AN = gebackeneKronen && (scanStufe === '1' || SCAN_BUESCHEL_AN);
export const ECHT = an('echt') || MALEREI || HOF_AN || AFRAME_AN;
/** Einzelschalter: `?x=1` schaltet ein, `?x=0` nimmt ihn aus `?echt=1` heraus. */
const teil = (name: string) => (suche.get(name) === '0' ? false : ECHT || an(name));
const weltbild = (name: string) => weltteil(name) || teil(name);
/** Foto-Blattkarten auf den Kronen der Blender-Szenen (`laubkarten.ts`). */
export const LAUBKARTEN_AN = teil('laubkarten');
/** D1817: Weide am linken Bildrand des Wehrs statt mitten im Becken, nur mit `?wehrziel=1`; `?weidenplatz=0` zeigt den Stand davor. */
export const WEIDENPLATZ_AN = WEHRZIEL_AN && suche.get('weidenplatz') !== '0';
/** D745: Hängende Blattkarten an den Weiden auch in der regulären Welt; `?weidenkarten=0` zeigt den Stand davor. */
export const WEIDENKARTEN_AN = LAUBKARTEN_AN || (WELTLOOK_AN && suche.get('weidenkarten') !== '0');
/**
 * Bachufer grün statt Schlamm: Bäche werden mit einer ganzen Rasterzelle (~10 m bei 384) als Biom
 * `wasser` gestempelt. Wo dort trocken ist, zählt die Zelle als Wiese — Farbe, Gras, Streu.
 */
export const UFER_GRUEN = weltbild('ufer');
/**
 * Rinde und Stammfuss an den Waldstämmen der Blender-Szenen (D262): `WaldHolz` bekommt den
 * Rinden-Scan, den die Engine-Bäume seit D224 tragen, und jedes Holz der Szene die Verdeckung am
 * Boden (`stammfuss.ts`).
 */
export const STAMM_AN = teil('stamm');
/**
 * Farbabgleich im Zwischenbild (D262): nimmt einen Teil des Sepiastichs der Stimmung heraus und
 * setzt eine sanfte S-Kurve. Berührt die entschiedene Tagesstimmung nicht — die Stimmung bleibt
 * `zielbild`, nur das fertige Bild wird abgeglichen. Gegenentwurf mit kühler Palette bleibt
 * ADR-0011 (Proposed).
 */
export const ABGLEICH_AN = teil('abgleich');
/**
 * Ruhige Verdeckung (D263): Der AO-Pass dreht seine Proben je Pixel mit weissem Rauschen und wird
 * nur mit vier Proben weichgezeichnet — es bleibt Korn, das in Bewegung flimmert. Mit dem Schalter
 * Bayer-Muster plus 4×4-Weichzeichnung mit Tiefengewicht (`Kontur.tsx`).
 */
export const AO_RUHIG = teil('aoruhig');
/**
 * Gras wie Gras (D266, `grasteppich.ts`): satteres Grün mit Farbflecken statt grau-weisser Spitzen,
 * Büschel (Höhe in ~70-cm-Flecken), dunkle Basis (Verdeckung im Rasen), Durchlicht im Gegenlicht,
 * kein Glanz. Der Teppich selbst — Dichte, Ringe, Wind — bleibt.
 */
/**
 * Gras-Vielfalt (D271, `?gras=2`): Pflanzenarten (Gras, Stroh, Kraut), Büschel mit kahlen Stellen, Halmkante
 * und -rippe. Anlass: Vergleich mit Phantom-Blade-Zero-Pressebildern am 12.11.2026 — dort fällt nicht die
 * Dichte auf, sondern Vielfalt. Schaltet `?gras=1` (Nahfeld, D268) mit ein.
 */
/**
 * Mip-Ketten mit Deckungserhalt für die Laub- und Nadelkarten (D273, `alphamips.ts`): dünne Blattränder
 * zerfallen beim Verkleinern sonst im Alpha-Test zu ausgefransten Flecken. `?mips=1` oder in `?echt=1`.
 */
export const MIPS_ERHALT = weltbild('mips');

/**
 * Gras aus feinen Horsten (D272, `?gras=3`): echte Halmbreite (3–8 mm) und Dichte über Karten mit je ~44
 * gezeichneten Halmen statt breiter Einzelhalme; schliesst `?gras=2` (Vielfalt) und `?gras=1` ein.
 */
/**
 * D282 (`?laub=2`, seit D283 Teil von `?echt=1`): Laubkarten aus gebackenen Büscheln echter Poly-Haven-Baummodelle (`laub-bueschel.webp`),
 * Blätter fast ohne Glanz, Mip-Kette mit Deckungserhalt, Krone ab ~15 m dichter und mit weniger Durchlicht.
 * Gegen weisse Säume und Krisseln (Flo 14.11.2026).
 */
// D283: Teil von `?echt=1` (Flo 14.11.2026 „mach alles davon“); `?laub=0` nimmt es heraus, `?laub=2` schaltet es einzeln ein.
export const LAUB_FEIN = suche.get('laub') === '2' || ((ECHT || WELTLOOK_AN) && suche.get('laub') !== '0');
/**
 * D284 (`?haus=1` / `?echt=1`): Hausscans — Putz, Schalung, Dachziegel, Sockel aus Poly-Haven-Texturen (CC0) auf
 * den prozeduralen Häusern (`hausmaterial.ts`), Farbe bleibt die Palette, die Textur bringt Struktur und Relief.
 */
export const HAUS_ECHT = weltbild('haus');
export const HAUS_POM_AN = POM_AN && (teil('haus') || an('pom'));
/** D285 (`?belag=1` / `?echt=1`): Wegbeläge aus Scans — Asphalt, Schotter, Erdpfad, Graspfad (`bandmaterial.ts`). */
export const BELAG_ECHT = weltbild('belag');
/**
 * D289 (`?bau=1` / `?echt=1`): Bauwelt (D287, `docs/design/BRACHLAND_Bauwelt_v1.md`) im Hausgenerator — Flachsatteldach
 * (~22° statt 40°), Giebelüberstand grösser als Traufüberstand, Einfirsthof (Wohnteil + Tenne unter einem First, Tennentor)
 * für grosse, längliche Grundrisse, Fensterkreuz und Vorhänge statt schwarzer Scheibe.
 */
export const BAUWELT_AN = weltbild('bau');
/**
 * D290 (`?lod2=1` / `?echt=1`): echte Silhouetten aus den amtlichen 3D-Gebäudemodellen (LoD2, LDBV, CC BY 4.0) —
 * Trauf- und Firsthöhe, Dachform, Firstrichtung je Gebäude (`public/world/oental-lod2.json`, `tools/lod2import.py`).
 */
export const LOD2_AN = weltbild('lod2');
/** D1751: Reihenhausdächer enden an der gemeinsamen Wand. Vorgabe an (Flo 30.12.2026), `?reihendach=0` zeigt den Stand davor. */
export const REIHENDACH_AN = weltbild('reihendach') ||
  (suche.get('musterhaus') === '2' && an('reihenende') && suche.get('reihendach') !== '0');
export const GRAS_FEIN = suche.get('gras') === '3';
export const GRAS_VIEL = suche.get('gras') === '2' || GRAS_FEIN;
export const GRAS_ECHT = teil('gras') || GRAS_VIEL;
/**
 * Bach im Wald (D267, `bandmaterial.ts`): Die Spiegelung zeigt unterhalb einer Waldkante (~7–27° über
 * dem Wasser) das dunkle Ufer statt Himmel. Ohne Szenenspiegelung reflektierte das Wasser gerade dort,
 * wo Fresnel am stärksten ist (flacher Blick), den hellen Himmel — es lag weiss im Wald.
 */
export const BACH_ECHT = weltbild('bach');
/**
 * Gewässer wie echt (D280, `bandmaterial.ts`): Wasser hat einen eigenen, dunklen Körper (Streulicht statt
 * schwarzer Albedo), Tiefe nach Uferabstand bis 3 m statt 0,8 m (Teiche und Weiher decken in der Mitte
 * statt Wiese durchscheinen zu lassen), kräftigere Himmelsspiegelung mit Waldkante, und Wellen aus
 * mehrlagigem Rauschen statt zweier Sinuszüge (kein Streifenmuster). Teiche/Weiher ruhig, Bäche bewegter.
 */
export const GEWAESSER_ECHT = weltbild('gewaesser');
/**
 * Wellenbild nach einem Blender-Wasser-Aufbau (D293, Quelle: Node-Bild von Flo, 15.11.2026): zur Rauschhöhe von
 * D280 eine verzerrte Ringwelle (Wave/Rings/Sine, Distortion ~4,8) zu gleichen Teilen — gebogene, unregelmässige
 * Kämme statt Beulen — und eine feine Lage für das Glitzern. Wirkt nur mit `gewaesser`.
 */
export const WELLEN_ECHT = weltbild('wellen') && GEWAESSER_ECHT;
/** Stauweiher hinter dem Wehr, aus dem GLB abgeleitet (D268, `weiher.ts`). */
export const WEIHER_AN = teil('weiher');
/**
 * Zeitliche Kantenglättung (D268, `Kontur.tsx`): Kamera-Jitter nach Halton (8 Stellungen), das fertige
 * Bild (nach Kontur, Verdeckung, Bloom) wird gegen das Vorbild aufgelöst — Reprojektion aus der
 * Tiefe, Nachbarschafts-Begrenzung. Gegen das Flimmern von Halmen und Blattkanten in Bewegung, das
 * MSAA nicht fasst (Kantenglättung wirkt nur an Dreieckskanten, nicht in Teilbildpunkt-Strukturen).
 * Kostet drei Vollbild-Ziele (~125 MB bei 2880×1800) und zwei Vollbildpässe.
 */
export const TAA_AN = teil('taa');
/**
 * Flur um die Set-Pieces (D267, `lod.ts`): Industrie- und Siedlungsboden zählt im Häuser-Freihaltekreis
 * eines Bauwerks (`frei.haeuser`) als Wiese. Die Häuser sind dort seit D155 weg, ihre Bodenfarbe blieb —
 * am Stauwehr eine flache, betongraue Ebene im Wald, die wie ein zugefrorener See las.
 */
export const FLUR_GRUEN = weltbild('flur');
/**
 * Weg B der Gegenüberstellung (D265): ein Himmelsfoto (HDRI, Poly Haven `alps_field`, CC0) als
 * Umgebungslicht für alle Standardmaterialien statt nur der gerechneten Hemisphäre. **Nicht** Teil
 * von `?echt=1`: Es ändert die entschiedene Lichtstimmung (`zielbild`, A-9/ADR-0011) — eine Probe
 * zum Ansehen, keine Vorgabe. `?hdri=1`; die Stärke mit `?hdristaerke=` (Vorgabe 0,8).
 */
export const HDRI_AN = an('hdri');
/**
 * D285 (`?umlicht=1` / `?echt=1`): Bildlicht aus dem eigenen Himmel. Der Spielhimmel der Stimmung (samt Boden-
 * ton) wird per PMREM zur Umgebungskarte und beleuchtet alle Standardmaterialien — Schattenseiten bekommen
 * Himmelsfarbe statt Schwarz, Glanz spiegelt den richtigen Himmel. Anders als `?hdri=1` (D265, Fremdfoto,
 * kühl-türkis) bleibt die Stimmung (A-9) erhalten. Stärke `?umlichtstaerke=` (Vorgabe 0,9).
 */
export const UMLICHT_AN = teil('umlicht') && !HDRI_AN;
export const UMLICHT_STAERKE = (() => { const v = Number(suche.get('umlichtstaerke')); return Number.isFinite(v) && v > 0 ? v : 0.9; })();
export const HDRI_STAERKE = (() => { const v = Number(suche.get('hdristaerke')); return Number.isFinite(v) && v > 0 ? v : 0.8; })();
/**
 * Querbett (D263, `lod.ts`): Breite in Metern jenseits der Uferkante, auf der die hohe Böschung auf
 * den Spiegel abgestochen wird; 0 = aus (Vorgabe). Zwei Netzecken (2 m) plus Rand.
 */
export const BETT_QUER = teil('bett') ? 3 : 0;
/**
 * Schattenkarte (D263): 2048² auf ±250 m sind ~24 cm je Schattenpixel, Schattenkanten im Gras
 * werden zu Treppen. `?echt=1` nimmt 4096² (~12 cm). `?schattenkarte=` überschreibt weiter.
 */
export const SCHATTEN_AUFLOESUNG = ECHT && suche.get('schattenkarte') === null ? 4096 : 2048;
/**
 * Szenenspiegelung im Wasser am Stauwehr (D255): nur einzeln mit `?wasserreflex=1`, **nicht** Teil von
 * `?echt=1`. Sechs Szenenpässe je Aufnahme (~22 Mio Dreiecke) machten das Bild unter SwiftShader so
 * schwer, dass kein Bildschirmfoto mehr zustande kam (12.11.2026), und D255 belegt keinen sichtbaren
 * Gewinn — der dunkle Keil am Wehr ist Geometrie (H-156c).
 */
export const WASSERREFLEX_AN = an('wasserreflex');
/**
 * Kantenglättung im Zwischenbild (`Kontur.tsx`): Seit D155 zeichnet die Szene für AO/Kontur/Bloom
 * in ein Renderziel mit `samples: 0` — `antialias` am Canvas wirkt dann nie, jede Kante hat
 * Treppen. `?msaa=0|2|4|8` setzt die Samples für die Messung am M1; `?echt=1` nimmt 4.
 */
export const MSAA: number = (() => {
  const roh = suche.get('msaa');
  const n = roh === null ? NaN : Number(roh);
  if ([0, 2, 4, 8].includes(n)) return n;
  // D450: In der Zielbild-Felsmulde glättet TAA allein — MSAA 4× kostete dort 4 B/s (19 → 23 am M1, 1920×1080)
  if (KANTEN.msaa) return KANTEN.msaa; // D739: `?kanten=msaa2|msaa4`
  return ECHT && !(LOOK_FELS_AN && TAA_AN) ? 4 : 0;
})();

/**
 * Sichtweite der Props an der Zielbild-Felsmulde (D464): Bäume werden ab 110 m × 1,3 = 143 m zum Fernbild statt ab
 * 176 m (Sichtweite „weit“ 1,6). Im Band 143–176 m standen 0,5 Mio. Dreiecke der Mittelstufe, dort ist ein Baum
 * noch ~120 Pixel hoch — die Fernbilder (D367) sind für 110 m gebaut. `?propweite=1.6` stellt den alten Wert her.
 */
export const LOOK_FELS_PROPWEITE: number = Number(suche.get('propweite')) > 0 ? Number(suche.get('propweite')) : 1.3;

/**
 * Pixeldichte der Zielbild-Felsmulde (D450): `?lookfels=1` rechnet mit 1 statt der Bildschirmdichte. Am M1 bei
 * 1440 × 900 gemessen: Dichte 2 → 15 B/s, Dichte 1 → 31 B/s; TAA und der Malfilter tragen die Kanten. `?dichte=2`
 * stellt die Bildschirmdichte wieder her.
 */
export const LOOK_FELS_DICHTE: number | null = (zielort?.laufzeit.pixeldichte || LOOK_FELS_AN) ? (Number(suche.get('dichte')) > 0 ? Number(suche.get('dichte')) : zielort?.laufzeit.pixeldichte ?? 1) : null;

/**
 * B — Pinselstriche (D269, `laubkarten.ts`, `grasteppich.ts`): Laub als grosse Striche mit Pinselbogen
 * statt Foto-Blättern, drei Farbbänder (Licht, Halbton, Schatten) nach der Beleuchtung der Hülle;
 * Gras mit breiteren Halmen und denselben Bändern. Braucht `laubkarten` (steckt in `echt` und `malerei`).
 */
export const PINSEL_AN = teil('pinsel') && (MALEREI || an('pinsel'));
/**
 * C — Malfilter (D269, `Kontur.tsx`): Kuwahara über das Szenenbild vor Kontur und Verdeckung. Vier
 * Sektoren, der mit der kleinsten Varianz gewinnt — Flächen werden glatt, Kanten bleiben. Nachteil:
 * Die „Striche“ liegen am Bildschirm, nicht an der Welt (Schiebefenster-Effekt in Bewegung).
 */
export const KUWAHARA_AN = teil('kuwahara') && (MALEREI || an('kuwahara'));

/** D296: echte Fensteröffnungen mit Laibungen, nur als einzelne Vergleichsprobe. */
export const FENSTERTIEFE_AN = an('fenstertiefe') || HAUSAUSBAU_AN;

/** D297: zusammenhängende Material-/Fenster-/Bewuchsprobe im Dorf, einzeln zuschaltbar. */
export const HAUSFRONT_AN = an('hausfront') || HOF_AN;
