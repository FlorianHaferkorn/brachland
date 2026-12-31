import * as THREE from 'three';
import { HEMI_BODEN, type Stimmung } from './stimmung.js';

/** Das Licht folgt der hellen Wolkenöffnung des vorhandenen Alpen-HDRIs. */
export const MILBINGER_TAGESLICHT = {
  sonnenstand: new THREE.Vector3(45.4, 66.9, -58.1),
  sonne: new THREE.Color('#fff0dc'),
  himmel: new THREE.Color('#bacbd6'),
  erde: new THREE.Color('#837769'),
  dunst: new THREE.Color('#a6b2af'),
  nebelNah: 27,
  nebelFern: 210,
  direkt: 2.45,
  hemisphaere: 1.32,
  umfeld: .66,
  belichtung: 1.65,
  schatten: .90,
  wolkenDrehung: 88 / 360,
} as const;

/** Bedecktes Œntal vor der Heilung. Die hellste Wolkenpartie gibt die Lichtrichtung vor. */
export const MILBINGER_WOLKENLICHT = {
  sonnenstand: new THREE.Vector3(47, 59, -60),
  sonne: new THREE.Color('#fff2df'),
  himmel: new THREE.Color('#abb5ba'),
  erde: new THREE.Color('#776d5f'),
  dunst: new THREE.Color('#999f9b'),
  nebelNah: 23,
  nebelFern: 198,
  direkt: 1.42,
  hemisphaere: 1.63,
  umfeld: .60,
  belichtung: 1.52,
  schatten: .65,
  wolkenDrehung: 42 / 360,
} as const;

/** Einfirsthof 708, Sonne aus hausframe.py (Azimut 195°, Höhe 14°).
 * Blender Y zeigt nach Norden, die Spielwelt hat Süden auf +Z. */
export const MODELLHOF_LICHT = {
  sonnenstand: new THREE.Vector3(-25.11, 24.19, 93.73),
  sonne: new THREE.Color(1, .66, .38),
  himmel: new THREE.Color('#a7a29a'), erde: new THREE.Color('#82786a'),
  dunst: new THREE.Color('#a69c8b'), nebelNah: 57, nebelFern: 600,
  direkt: 3.8, hemisphaere: 1.85, umfeld: .65,
  belichtung: 1.95, schatten: .96,
} as const;

/**
 * Siedlung am Reihenende (D1721). Sonne und Himmel aus `siedlungslicht` in `tools/hausbau/siedlung.py`: Sonne 4,1 mit
 * (1 · 0,844 · 0,63), Himmel aus `alps_field_1k.hdr` über die Halbkugel gerechnet (2,25 · 2,96 · 4,23 auf waagerechtem Boden).
 * Stärke mal Belichtung ergibt die Blender-Werte. Den Sonnenstand gibt die Tageszeit vor, das gebackene Licht hängt daran.
 */
export const SIEDLUNG_LICHT = {
  sonne: new THREE.Color(1, .844, .63),
  himmel: new THREE.Color(.53, .70, 1), erde: new THREE.Color(.42, .39, .26),
  dunst: new THREE.Color('#b9c2c4'), nebelNah: 40, nebelFern: 420,
  direkt: 2.48, hemisphaere: 2.56, umfeld: .30, belichtung: 1.65, schatten: 1,
} as const;
/** Weltausschnitt der Siedlung (x0, z0, x1, z1), Auslauf wie am Milbinger Straßenraum. */
export const SIEDLUNG_RAHMEN = new THREE.Vector4(1296, -276, 1392, -196);
/** D1761: Hof des Försterhauses. Das gebackene Umlicht gilt bei `SIEDLUNG_LICHT`, unter der Tagesstimmung wurden Schatten schwarz. */
export const FOERSTER_RAHMEN = new THREE.Vector4(372, -845, 425, -775);
/** Sonne und Himmel wie am Reihenende. Die Sichtweite bleibt die der Tagesstimmung, der Wald steht hier gleich hinter dem Haus. */
export const FOERSTER_LICHT = { ...SIEDLUNG_LICHT, dunst: new THREE.Color('#8b9499'), nebelNah: 60, nebelFern: 2400 } as const;

type Lichtwerte = Pick<Stimmung, 'sonne' | 'sonneStaerke' | 'umgebung' | 'umgebungStaerke' | 'belichtung' | 'nebel' | 'nebelNah' | 'nebelFern' | 'schatten'>;
/** D1784: `FOERSTER_LICHT` gilt für den Vormittag, an dem Flo das Haus abgenommen hat (`zeit=0.46`). Zu jeder anderen Stunde ändern sich
 * Sonne, Himmel und Dunst im selben Verhältnis wie im übrigen Tal. Sonst stünde das Haus abends in hellem Tageslicht, und nachts,
 * wenn das Ortslicht aussetzte, wäre alles mit gebackenem Umlicht schwarz. */
export function foersterTageslicht(s: Lichtwerte, bezug: Lichtwerte) {
  const heller = s.belichtung / bezug.belichtung;
  const folge = (farbe: THREE.Color, jetzt: string, damals: string, staerke: number) => {
    const a = new THREE.Color(jetzt), b = new THREE.Color(damals);
    return new THREE.Color(farbe.r * a.r / b.r, farbe.g * a.g / b.g, farbe.b * a.b / b.b).multiplyScalar(staerke * heller);
  };
  const umfeld = s.umgebungStaerke / bezug.umgebungStaerke;
  return { ...FOERSTER_LICHT,
    sonne: folge(FOERSTER_LICHT.sonne, s.sonne, bezug.sonne, s.sonneStaerke / bezug.sonneStaerke),
    himmel: folge(FOERSTER_LICHT.himmel, s.umgebung, bezug.umgebung, umfeld),
    erde: folge(FOERSTER_LICHT.erde, s.umgebung, bezug.umgebung, umfeld),
    dunst: folge(FOERSTER_LICHT.dunst, s.nebel, bezug.nebel, 1),
    nebelNah: FOERSTER_LICHT.nebelNah * s.nebelNah / bezug.nebelNah,
    nebelFern: FOERSTER_LICHT.nebelFern * s.nebelFern / bezug.nebelFern,
    umfeld: FOERSTER_LICHT.umfeld * heller,
    schatten: (s.schatten ?? 1) / (bezug.schatten ?? 1) };
}

/** D1765: Unter diesem Himmel wirken Halme und Boden der Region blass, weil sie sich nicht gegenseitig verschatten.
 * Der Faktor nähert sie der gerechneten Wiese am Haus an. Die Szene stellt ihn mit dem Ortslicht, sonst ist er 1. */
export const FOERSTER_WIESE = new THREE.Vector3(.50, .52, .34);
/** D1816: Halme und Boden am Haus kennen ihre gegenseitige Verdeckung, die Wiese der Region nicht. Am Tag gleicht die Sonne das aus. Nachts bleibt
 * nur Himmelslicht, das Haus stand auf einem schwarzen Fleck neben einer doppelt so hellen Wiese. Je schwächer die Sonne gegenüber dem
 * Vormittag, desto mehr Himmelslicht kommt deshalb bei den Pflanzen am Haus an: nachts `WIESENNACHT`-mal so viel, am Tag 1.
 * Abweichung von der Physik zugunsten eines gleich hellen Bodens. */
export const wiesentiefe = (sonne: number, bezug: number) => THREE.MathUtils.smoothstep(sonne / bezug, .2, .9);
export const WIESENNACHT = 1.9;
export const WIESENHELLE = { value: 1 };
export const ORTSWIESE = { value: new THREE.Vector3(1, 1, 1) };

const leuchtdichte = (farbe: THREE.Color) => .2126 * farbe.r + .7152 * farbe.g + .0722 * farbe.b;

/** Streulicht im offenen Tal. Die Himmelsfarbe wechselt bei gleicher Leuchtdichte.
 * Wie viel Licht der Boden zurückwirft, hängt vom Sonnenstand und seiner diffusen Reflexion ab. */
function tallicht(himmel: THREE.Color, erde: THREE.Color, sonne: THREE.Color,
  sinHoehe: number, direkt: number, hemisphaere: number, schatten: number) {
  const tag = THREE.MathUtils.smoothstep(direkt, .45, 1.65);
  const streulicht = new THREE.Color('#b6c8da');
  streulicht.multiplyScalar(leuchtdichte(himmel) / leuchtdichte(streulicht));
  const oben = himmel.clone().lerp(streulicht, .70 * tag);
  const einfall = sonne.clone().multiplyScalar(direkt * Math.max(0, sinHoehe) / hemisphaere).add(oben);
  const reflexion = THREE.MathUtils.clamp(leuchtdichte(einfall) * .17,
    leuchtdichte(erde), leuchtdichte(erde) + .065);
  const unten = erde.clone().lerp(einfall.multiplyScalar(reflexion / Math.max(1e-6, leuchtdichte(einfall))), .80 * tag);
  return { himmel: oben, erde: unten, schatten: schatten + (1 - schatten) * .34 * tag };
}

/** Der Ortsübergang interpoliert zwischen bereits abgestimmten Lichtquellen. */
export function mitTalOrtslicht<T extends Pick<typeof MILBINGER_TAGESLICHT,
  'himmel' | 'erde' | 'sonne' | 'sonnenstand'> & { direkt: number; hemisphaere: number; schatten: number }>(licht: T) {
  const gestreut = tallicht(licht.himmel, licht.erde, licht.sonne,
    licht.sonnenstand.y / licht.sonnenstand.length(), licht.direkt, licht.hemisphaere, licht.schatten);
  // Bei geschlossener Wolkendecke erreicht mehr diffuses Licht die Fassade unter der Traufe.
  const diffusanteil = licht.hemisphaere / (licht.hemisphaere + licht.direkt);
  return { ...licht, ...gestreut, hemisphaere: licht.hemisphaere * (1 + .24 * diffusanteil) };
}

export function mitTallicht(s: Stimmung): Stimmung {
  if (s.sonneStaerke <= .45) return s;
  const tag = THREE.MathUtils.smoothstep(s.sonneStaerke, .45, 1.65);
  const klar = 1 - THREE.MathUtils.smoothstep(s.atmosphaere?.dunstTiefe ?? .04, .03, .05);
  const licht = tallicht(new THREE.Color(s.umgebung), new THREE.Color(s.hemiBoden ?? HEMI_BODEN),
    new THREE.Color(s.sonne), s.sonnenstand[1] / Math.hypot(...s.sonnenstand),
    s.sonneStaerke, s.umgebungStaerke, s.schatten ?? 1);
  return { ...s, umgebung: '#' + licht.himmel.getHexString(), hemiBoden: '#' + licht.erde.getHexString(),
    schatten: licht.schatten, nebelFern: s.nebelFern * (1 + .16 * tag * klar) };
}

/** Volles Ortslicht am Straßenraum, weicher Auslauf zur übrigen Region und bei Nacht. */
export function milbingerLichtanteil(rahmen: THREE.Vector4, x: number, z: number, sonnenstaerke: number): number {
  const dx = Math.max(0, rahmen.x - x, x - rahmen.z), dz = Math.max(0, rahmen.y - z, z - rahmen.w);
  return (1 - THREE.MathUtils.smoothstep(Math.hypot(dx, dz), 11, 56))
    * THREE.MathUtils.smoothstep(sonnenstaerke, .85, 1.8);
}
