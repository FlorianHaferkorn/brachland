/** D1801, D1832: Maße des langen Saals ohne three.js, Raumkoordinaten in m, z zum Eingang. Bau (`saal.ts`) und Gehen (`saalgang.ts`) lesen dieselben Werte. */
export const SAAL = { b: 5.2, t: 12, h: 2.8 } as const;
const X = SAAL.b / 2, Z = SAAL.t / 2;

/** Balken: Unterkante 2,56 m. 24 cm hoch bei 5,2 m Spannweite und 1,33 m Abstand; mit 20 cm wie im kurzen Saal böge er sich sichtbar durch.
 * Acht Stück, das Raster liegt zur Tür hin: Die vordere Laterne hängt so groß genug im Bild. Zu den Stirnwänden bleiben 1,3 und 1,4 m. */
export const BALKEN = { hoch: .24, breit: .18, orte: Array.from({ length: 8 }, (_, i) => +(-4.72 + 1.33 * i).toFixed(2)) } as const;
/** Bett: 1,907 × 0,766 m, Kopf an der Wand, Fuß zum Gang. */
export const BETT = { lang: 1.907, breit: .766, x: X - .05 - .955 } as const;
const reihe = (vorn: number) => { const hinten = -Z + .5, paar = .95, luecke = (vorn - hinten - 4 * paar) / 5; return Array.from({ length: 10 }, (_, i) => hinten + Math.ceil(i / 2) * luecke + Math.floor(i / 2) * paar).reverse(); };
/** Bettmitten in z, von vorn nach hinten. Links steht vorn noch der Tisch, darum rückt die Reihe enger zusammen. */
export const REIHEN = { links: reihe(3.78), rechts: reihe(4.42) } as const;
/** Das einzige freie Bett: rechts vorn, gemacht, die Decke gefaltet. */
export const FREI = { seite: 'rechts', nummer: 0 } as const;
/** Laternen in einer Reihe, jede an einem Balken. `unten` ist die Höhe des Fußes, darüber Gehäuse und Kette bis zum Balken. */
// D1849: Türmitte im Rückblick, drei Balkenfelder Abstand. Lichte Höhe wie an der Tür (D1833).
export const LATERNEN = [7, 4, 1].map(i => [0, BALKEN.orte[i]!] as const);
export const LATERNE = { unten: 2.05, halb: .13 } as const;
/** Tisch und Bank vorn links, beide längs der Wand. */
export const TISCH = { x: -2.145, z: 5.33, lang: 1.28, breit: .8, hoch: .74 } as const;
export const BANK = { x: -1.52, z: 5.32, lang: 1.3, breit: .3, hoch: .45 } as const;
/** Stuhl und Hocker mit Leiterstuhl an der Rückwand: Standflächen am Modell gemessen, der Test hält sie daran fest. */
export const STUEHLE = [{ x0: .14, x1: .69, z0: -5.93, z1: -5.3, hoch: .99 }, { x0: -.37, x1: .15, z0: -5.94, z1: -5.35, hoch: 1.47 }] as const;
