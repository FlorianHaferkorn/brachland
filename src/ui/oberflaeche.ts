/** D1609–D1620, seit 27.12.2026 Vorgabe (Freigabe Flo); `?oberflaeche=0` zeigt vorher. Beim Start vor der Regionswahl lesbar, ohne Welt- oder DOM-Abhängigkeit. */
export const OBERFLAECHE = typeof location !== 'undefined'
  && new URLSearchParams(location.search).get('oberflaeche') !== '0';

/** D1729: Stube erst zeigen, wenn Raum und Person fertig sind. Vorgabe aus, Freigabe durch Flo. */
export const STUBENSTART = typeof location !== 'undefined'
  && new URLSearchParams(location.search).get('stubenstart') === '1';

/** D1746: Möbelmodelle der drei freigegebenen Räume auch im Bau zeigen, der sie packt. Vorgabe aus, Freigabe durch Flo. */
export const STUBENMODELLE = typeof location !== 'undefined'
  && new URLSearchParams(location.search).get('stubenmodelle') === '1';

/** D1747: Im Torfstadel liegt die Decke auf der Unterlage des Feldbetts, statt dass diese durchstößt. Vorgabe aus, Freigabe durch Flo. */
export const FELDBETT = typeof location !== 'undefined'
  && new URLSearchParams(location.search).get('feldbett') === '1';

/** D1748: Im Ortsfenster dreht sich der Blick zur Person wie im Gespräch und kehrt danach zurück. Vorgabe aus, Freigabe durch Flo. */
export const ORTSBLICK = typeof location !== 'undefined'
  && new URLSearchParams(location.search).get('ortsblick') === '1';

/** D1782: Wirtsstube nach `raum-dorf-wirt.jpg` mit weitem Blick beim Hereinkommen. Vorgabe aus, Freigabe durch Flo. */
export const WIRTSSTUBE = typeof location !== 'undefined'
  && new URLSearchParams(location.search).get('wirtsstube') === '1';
export const hatEinblick = (id: string | undefined): boolean => WIRTSSTUBE && id === 'dorf-wirt';

/** D1801: Langer Schlafsaal an der Terrasse nach `raum-saal-lang.jpg`. Seit 01.01.2027 Vorgabe (Freigabe Flo, D1849); `?saal=0` zeigt die alte Stube. */
export const SAAL = typeof location !== 'undefined'
  && new URLSearchParams(location.search).get('saal') !== '0';
/** Welcher Raum wirklich aufgeht. `innen` am Ort bleibt, wie es ist; den langen Saal gibt es nur mit seinem Schalter. */
export const wirksameRaumart = <A extends string>(ort: { id: string; innen?: A }, saal = SAAL): A | 'saal-lang' | undefined => saal && ort.id === 'terrasse-saal' && ort.innen ? 'saal-lang' : ort.innen;
export const hatSaal = (id: string | undefined): boolean => SAAL && id === 'terrasse-saal';

/** D1646–D1655. Nur die drei freigegebenen Räume samt Ortswahl. */
export function hatStubenbild(id: string | undefined): boolean {
  return OBERFLAECHE && (id === 'dorf-wirt' || id === 'dorf-schmied' || id === 'torfstadel');
}

/** D1745, D1762: Einrichtung der einfachen Stuben, des Warts und der Zufluchten bei gleicher Kamera. */
export const EINGERICHTET: readonly string[] = ['dorf-foerster', 'dorf-alte', 'dorf-bursche', 'dorf-magd', 'hof-tremmel',
  'steinbruch-wart', 'almhuette', 'terrasse-saal', 'unterstand-mitte', 'remise-am-steig', 'schuppen-nordufer', 'blockstelle', 'feldscheune-waldrand', 'heustadel-graben', 'stadel-hangweg'];
/** Räume, die ohne Schalter eingerichtet sind. Je Raum einzeln, erst nach Flos Freigabe und der Messung am M1. */
export const EINRICHTUNG_VORGABE: readonly string[] = [];
/** `?einrichtung=1` alle, `=0` keiner, sonst Ortsnamen mit Komma: `?einrichtung=remise-am-steig`. */
export const eingerichteteRaeume = (wert: string | null): readonly string[] => wert === null ? EINRICHTUNG_VORGABE
  : wert === '1' ? EINGERICHTET : EINGERICHTET.filter(id => wert.split(',').includes(id));
const eingerichtet = eingerichteteRaeume(typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('einrichtung'));
export const hatEinrichtung = (id: string): boolean => eingerichtet.includes(id);
/** Der Raum füllt das ganze Bild. Dahinter steht die Welt still, auch wenn sie noch baut; sonst zeichnet sie unsichtbar weiter und das Bild ruckelt. */
/** Nur zum Vergleich am Messgerät: `?weltruht=0` lässt sie hinter eingerichteten Räumen weiterbauen wie bis 31.12.2026. */
const WELTRUHT = typeof location === 'undefined' || new URLSearchParams(location.search).get('weltruht') !== '0';
export const verdecktWelt = (id: string | undefined): boolean => hatStubenbild(id) || hatSaal(id) || OBERFLAECHE && WELTRUHT && id !== undefined && hatEinrichtung(id);
