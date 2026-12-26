/**
 * D192: Sichtlinie bei Zielaufschaltung — rein, ohne three.js, damit sie testbar bleibt.
 *
 * Die Kamera zog bisher nur ein, wenn zwischen ihr und der **Figur** etwas stand (`Kamera` in
 * `RegionsSzene.tsx`). Bei Aufschaltung fehlten zwei Fälle: Der Schulterversatz (0,85 m zur Seite)
 * schob die Kamera nach der Prüfung in einen Stamm, und zwischen Kamera und **Ziel** wurde gar nicht
 * geprüft — ein Baum zwischen beiden verdeckte den Gegner, den man gerade lesen soll.
 *
 * Geprüft wird gegen dieselbe Frage wie bisher (`versperrt`: Kollisionsfeld + Gelände), nicht per
 * Raycast gegen die Szene — bei 155.000 Props je Bild unbezahlbar, das Rasterfeld antwortet in
 * konstanter Zeit.
 */
export type Punkt = readonly [number, number, number];
export type Versperrt = (x: number, y: number, z: number) => boolean;

/** So weit unter dem Sturz (m) gilt für die Kamera schon Wand: Nahebene und Balkenbreite. */
const STURZ_LUFT = 0.1;

/**
 * Was der Kamera im Weg ist: Wände und Stämme (`schiebeRaus`, nach oben unbegrenzt), der Boden — und über einer
 * Türöffnung die Wand (D789). Die Körper der Felsmulde zählen nicht (D944): Ohne sie hielt die Kamera den Giebel für Luft, blieb draussen stehen und sah nur
 * noch die Hütte, während die Figur drinnen war.
 */
export function kameraVersperrt(
  k: { schiebeRaus(x: number, z: number, fuss?: number): [number, number]; sturzHoehe?(x: number, z: number): number | null },
  boden: (x: number, z: number) => number,
): Versperrt {
  return (x, y, z) => {
    const [kx, kz] = k.schiebeRaus(x, z, Infinity);
    if (kx !== x || kz !== z) return true;
    const g = boden(x, z);
    if (y < g + 0.45) return true;
    const sturz = k.sturzHoehe?.(x, z);
    return sturz != null && y > g + sturz - STURZ_LUFT;
  };
}

/**
 * Probenabstand in Metern. Fest je Meter, nicht fest je Strecke: Zwölf Proben auf zehn Meter liegen
 * 0,8 m auseinander und springen über einen Stamm (Radius 0,55–0,65 m) — im ersten Testlauf passiert.
 */
export const PROBE_ABSTAND = 0.3;

/**
 * Ist die Strecke a → b frei? Proben alle `PROBE_ABSTAND` m, a selbst nicht. `randB` Meter vor b
 * werden nicht geprüft — das Ziel steht oft dicht an einem Stamm, und der Stamm *neben* ihm
 * verdeckt es nicht.
 */
export function sichtFrei(a: Punkt, b: Punkt, versperrt: Versperrt, randB = 0): boolean {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const laenge = Math.hypot(dx, dy, dz);
  if (laenge < 1e-6) return !versperrt(a[0], a[1], a[2]);
  const bis = Math.max(0, 1 - randB / laenge);
  const proben = Math.max(1, Math.ceil((laenge * bis) / PROBE_ABSTAND));
  for (let i = 1; i <= proben; i++) {
    const t = (bis * i) / proben;
    if (versperrt(a[0] + dx * t, a[1] + dy * t, a[2] + dz * t)) return false;
  }
  return true;
}

/** Abstand, unter dem das Ziel nicht mehr auf Sicht geprüft wird (seine eigene Kapsel und Nachbarn). */
export const ZIEL_RAND = 0.8;

/** Halbierungen an der Grenze: 0,3 m / 2^6 ≈ 5 mm. */
const HALBIERUNGEN = 6;

/** Grösster Wert zwischen `gut` und `schlecht`, für den `frei` noch gilt. */
function grenze(gut: number, schlecht: number, frei: (t: number) => boolean): number {
  for (let k = 0; k < HALBIERUNGEN; k++) {
    const m = (gut + schlecht) / 2;
    if (frei(m)) gut = m; else schlecht = m;
  }
  return gut;
}

/**
 * D781: Freie Länge der Strecke a → b in Metern, `puffer` vor dem Hindernis. Stetig: Proben alle
 * `PROBE_ABSTAND` m, dann wird die Grenze halbiert. Zehn feste Proben je Arm liessen den Abstand in
 * Stufen von 0,6 m springen — beim Umkreisen eines Stamms pumpte die Kamera (G-135).
 */
export function freieLaenge(a: Punkt, b: Punkt, versperrt: Versperrt, puffer = 0): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const laenge = Math.hypot(dx, dy, dz);
  if (laenge < 1e-6) return laenge;
  const frei = (t: number) => !versperrt(a[0] + dx * t, a[1] + dy * t, a[2] + dz * t);
  const proben = Math.ceil(laenge / PROBE_ABSTAND);
  for (let i = 1; i <= proben; i++) {
    if (!frei(i / proben)) return Math.max(0, grenze((i - 1) / proben, i / proben, frei) * laenge - puffer);
  }
  return laenge;
}

/**
 * D781: Arm einziehen hart, ausfahren weich. Gemerkt wird nur, um wie viel er gekürzt ist — so folgt
 * der Arm ohne eigenen Nachlauf, solange nichts im Weg steht.
 * D943: Mit `hart` ist nur diese Kürzung (das Gelände) sofort fällig, der Rest zieht weich ein. Für die freie Sicht im Kampf:
 * Der Stamm löst sich dort auf; hart eingezogen sprang die Kamera im Wald um 3,35 m in einem Bild.
 */
export function kuerzungSchritt(kuerzung: number, soll: number, dt: number, rate = 2.5, hart = soll, einzug = 5): number {
  return soll >= kuerzung ? Math.max(Math.min(hart, soll), kuerzung + (soll - kuerzung) * Math.min(1, dt * einzug))
    : kuerzung + (soll - kuerzung) * Math.min(1, dt * rate);
}

/** Steigung (tan), die Bodenhöhe h im waagerechten Abstand s verlangt. */
function hangSteigung(h: number, s: number, knie: number, blickY: number, waag: number): number {
  return Math.max((h + 0.5 - blickY) / s, ((h + 0.1 - knie) * (waag / s) - (blickY - knie)) / waag);
}

/**
 * D781: Um wie viel (rad) die Kamera steigen muss, weil das Gelände **hinter** der Figur ansteigt.
 * Bisher drückte so ein Hang den Arm bis auf `KAMERA_MIN` an die Figur: Füsse und Kampffläche weg
 * (G-152). Gehoben wird nur so weit wie nötig: Der Arm bleibt `luft` über dem Boden, und von der
 * Kamera sind die Knie (0,9 m unter dem Blickpunkt) zu sehen. Abgezogen wird, was schon ebener Grund
 * verlangte — dort bleibt alles wie vorher, auch beim Blick nach oben. Ein Absatz unter dem Arm (Bachbett,
 * Böschung) hebt nichts (im Bild gesehen: die erste Fassung hob dort bis fast senkrecht).
 */
export function hangHebung(o: {
  x: number; z: number; blickY: number; gier: number; neigung: number; weit: number; max: number;
  boden: (x: number, z: number) => number;
}): number {
  const sx = Math.sin(o.gier), sz = Math.cos(o.gier);
  const waag = o.weit * Math.cos(o.neigung), fuss = o.boden(o.x, o.z), knie = o.blickY - 0.9;
  const proben = Math.max(1, Math.ceil(waag / PROBE_ABSTAND));
  let hang = Math.tan(o.neigung), eben = hang;
  for (let i = 1; i <= proben; i++) {
    const s = (waag * i) / proben;
    // Näher als 0,6 m zählt nicht: eine Stufe unter den Füssen ist kein Hang.
    if (s < 0.6) continue;
    hang = Math.max(hang, hangSteigung(o.boden(o.x + sx * s, o.z + sz * s), s, knie, o.blickY, waag));
    eben = Math.max(eben, hangSteigung(fuss, s, knie, o.blickY, waag));
  }
  return Math.max(0, Math.min(o.max, Math.atan(hang)) - Math.min(o.max, Math.atan(eben)));
}

/**
 * Längster Kameraarm in [min, max], bei dem die Schulterkamera frei steht und Figur **und** Ziel
 * sieht. Kamera = blick + richtung·r + versatz. Gesucht wird von aussen nach innen in `schritte`
 * Stufen, die Grenze dann halbiert (D781: stetig statt Sprüngen von 0,6 m). Steht ein Stamm zwischen
 * Figur und Gegner (dann sieht **kein** Arm das Ziel), zählt nur noch die Figur: Heranfahren würde den
 * Gegner auch nicht zeigen und nähme die Übersicht. Findet sich sonst nichts, gilt `min`.
 */
export function armMitSicht(o: {
  blick: Punkt; richtung: Punkt; versatz: Punkt; ziel: Punkt | null;
  min: number; max: number; versperrt: Versperrt; schritte?: number;
}): number {
  const n = o.schritte ?? 8;
  if (o.max <= o.min) return o.min;
  const lage = (r: number): Punkt => [
    o.blick[0] + o.richtung[0] * r + o.versatz[0],
    o.blick[1] + o.richtung[1] * r + o.versatz[1],
    o.blick[2] + o.richtung[2] * r + o.versatz[2],
  ];
  const suche = (ziel: Punkt | null): number | null => {
    const gut = (r: number) => {
      const k = lage(r);
      return !o.versperrt(k[0], k[1], k[2]) && sichtFrei(o.blick, k, o.versperrt)
        && (!ziel || sichtFrei(k, ziel, o.versperrt, ZIEL_RAND));
    };
    for (let i = 0; i <= n; i++) {
      const r = o.max - ((o.max - o.min) * i) / n;
      if (!gut(r)) continue;
      return i === 0 ? r : grenze(r, o.max - ((o.max - o.min) * (i - 1)) / n, gut);
    }
    return null;
  };
  if (!o.ziel) return suche(null) ?? o.min;
  const mitZiel = suche(o.ziel);
  if (mitZiel !== null) return mitZiel;
  // Sieht die Figur das Ziel selbst, gehört die Kamera nah an sie (wie D192). Sieht auch sie es nicht, bleibt die Übersicht.
  return sichtFrei(o.blick, o.ziel, o.versperrt, ZIEL_RAND) ? o.min : suche(null) ?? o.min;
}

/**
 * D1325: Welche Schulter? `armMitSicht` kürzt nur den Arm; stand ein Stamm neben der Figur, blieb die Kamera mit vollem
 * Seitenversatz dahinter, und er verdeckte das halbe Bild samt Gegner. Darum wird zuerst die Seite gewählt, dann der Arm:
 * dieselbe Schulter, solange sie sieht; sonst die andere; sonst halber, sonst kein Versatz.
 * D1328: Über der linken Schulter steht die Kamera 1,3-mal so weit aussen, sonst ragt der Speer auf dem Rücken vor den Gegner.
 */
export const SCHULTERWAHL = {
  /** So lange (s) muss die jetzige Lage verdeckt sein, bevor gewechselt wird — ein Stamm, der vorbeizieht, zählt nicht. */
  verdeckt: 0.05,
  /** So lange (s) bleibt eine gewählte Lage mindestens. */
  halten: 1.2,
  /** So lange (s) muss die rechte Schulter wieder frei sein, bevor die Kamera zurückkehrt. */
  zurueck: 1.5,
  /** Halber Winkel (rad) um die Blicklinie, der nahe der Kamera frei sein muss, und wie weit (m): Ein Stamm dort füllt das Bild. */
  winkel: 0.17, nah: 3,
  /** Kürzer als dieser Anteil des Arms gilt eine Lage nicht als gut: lieber die andere Schulter als an den Rücken gedrückt. */
  arm: 0.6,
  /** Tempo des Wechsels: höchstens so viele Anteile je Sekunde, am Ende weich (rechts nach links rund 0,8 s). */
  tempo: 3.5, weich: 8,
  /** Lagen in der Reihenfolge, in der sie versucht werden: rechts, links, halb rechts, genau dahinter. */
  lagen: [1, -1.3, 0.5, 0],
} as const;
/** Anteil des Seitenversatzes: 1 = rechte Schulter (Vorgabe), negativ = linke, 0 = genau dahinter. */
export interface Schulterlage { anteil: number; verdeckt: number; seit: number; rechtsFrei: number }
export const neueSchulterlage = (): Schulterlage => ({ anteil: 1, verdeckt: 0, seit: SCHULTERWAHL.halten, rechtsFrei: 0 });

/** Sieht eine Kamera bei `k` das Ziel, ohne dass nahe vor ihr etwas ins Bild ragt? */
export function klareSicht(k: Punkt, ziel: Punkt, versperrt: Versperrt): boolean {
  if (versperrt(k[0], k[1], k[2]) || !sichtFrei(k, ziel, versperrt, ZIEL_RAND)) return false;
  const dx = ziel[0] - k[0], dy = ziel[1] - k[1], dz = ziel[2] - k[2], weit = Math.hypot(dx, dz) || 1;
  const nah = Math.min(SCHULTERWAHL.nah, weit - ZIEL_RAND) / weit;
  if (nah <= 0) return true;
  for (const w of [SCHULTERWAHL.winkel, -SCHULTERWAHL.winkel]) {
    const c = Math.cos(w), s = Math.sin(w);
    if (!sichtFrei(k, [k[0] + (dx * c - dz * s) * nah, k[1] + dy * nah, k[2] + (dx * s + dz * c) * nah], versperrt)) return false;
  }
  return true;
}

/**
 * Ein Schritt der Schulterwahl; ändert `lage` und gibt den gewünschten Anteil zurück (der Aufrufer zieht weich nach).
 * `sieht(anteil)`: Ist die Kamera mit diesem Anteil des Versatzes gut gestellt? Ohne freie Lage bleibt es bei der jetzigen.
 */
export function schulterSchritt(lage: Schulterlage, sieht: (anteil: number) => boolean, dt: number): number {
  const W = SCHULTERWAHL;
  lage.seit += dt;
  const rechts = sieht(1), gut = lage.anteil === 1 ? rechts : sieht(lage.anteil);
  lage.rechtsFrei = rechts ? lage.rechtsFrei + dt : 0;
  lage.verdeckt = gut ? 0 : lage.verdeckt + dt;
  if (lage.seit < W.halten) return lage.anteil;
  let neu: number | undefined;
  if (!gut) {
    if (lage.verdeckt >= W.verdeckt) for (let i = 0; i < W.lagen.length; i++) {
      const a = W.lagen[i];
      if (a !== lage.anteil && sieht(a)) { neu = a; break; }
    }
  }
  else if (lage.anteil !== 1 && lage.rechtsFrei >= W.zurueck) neu = 1;
  if (neu !== undefined) { lage.anteil = neu; lage.seit = 0; lage.verdeckt = 0; }
  return lage.anteil;
}

/** Zieht den gezeigten Anteil zum gewählten nach: gleichmässig über den Weg, weich ins Ziel. */
export function schulterZug(jetzt: number, soll: number, dt: number): number {
  const weg = (soll - jetzt) * Math.min(1, dt * SCHULTERWAHL.weich), hoechstens = SCHULTERWAHL.tempo * dt;
  return jetzt + Math.max(-hoechstens, Math.min(hoechstens, weg));
}

/** D944: So weit (Anteil des halben Bildwinkels) dürfen die Füsse unter der Bildmitte liegen. */
export const FUSSRAND = 0.86;
/**
 * D944: Höhe des Blickpunkts, bei der die Füsse im Bild bleiben. Der Blick geht zum Teil zum Gegner; steht der oben an der
 * Mauer und die Figur unten, rutschte sie aus dem unteren Bildrand (38 % der Zeit im Hangfilm). Gesenkt wird nur so weit wie nötig.
 */
export function blickMitFuessen(kameraY: number, zielY: number, zielWeit: number, fussY: number, fussWeit: number, winkelGrad: number): number {
  const hoechstens = Math.atan2(fussY - kameraY, Math.max(fussWeit, 0.1)) + FUSSRAND * winkelGrad * Math.PI / 360;
  return hoechstens >= 1.5 ? zielY : Math.min(zielY, kameraY + Math.tan(hoechstens) * zielWeit);
}

/**
 * D786 (G-152): Die Kamera folgt der Figur weich, **dreht** aber sofort mit Maus, Stick und Taste. Bisher wurde die
 * ganze Kameralage geglättet (Zeitkonstante 0,25 s): Nach dem Loslassen kippte das Bild noch 3,4° weiter. Nur ein
 * Sprung des Blickwinkels (der Markengriff dreht die Figur zum Tier) wird weich nachgezogen.
 */
export const KAMERA_NACHZUG = 4;
/** Mehr Drehung in einem Bild (rad) ist kein Mauszug, sondern ein Sprung. */
export const GIER_SPRUNG = 0.6;
const um = (w: number) => Math.atan2(Math.sin(w), Math.cos(w));
/** Rest (rad), um den die Kamera dem Blick noch hinterherläuft; `delta` ist die Drehung dieses Bildes. */
export function gierNachlauf(rest: number, delta: number, dt: number): number {
  const d = um(delta);
  return um(Math.abs(d) > GIER_SPRUNG ? rest + d : rest) * (1 - Math.min(1, dt * KAMERA_NACHZUG));
}

/** Schulterversatz der Zielkamera (m): normal (D167) und höchstens. */
export const SCHULTER_NAH = 0.85, SCHULTER_BREIT = 2.2;
/** So weit (m) soll das Ziel in der Tiefe der Figur neben ihrer Mitte liegen — im Bild geprüft: 0,45 m liessen den Wolf halb verdeckt. */
export const SCHULTER_FREI = 0.6;
/** D1243, im Kampfbild: weiter hinaus. Gerechnet verdeckt die eigene Figur den Wolf auf 1,6 m zu 6 statt 19 %, auf 1,2 m zu 19 statt 36 %; die Sicht wird bis 7° schräger. */
export const SCHULTER_KLAR = { frei: 0.9, breit: 3 } as const;

/**
 * D790: Wie weit die Zielkamera seitlich versetzt steht. Die Sehlinie zum Ziel läuft in der Tiefe der Figur um
 * `versatz · abstand / (arm + abstand)` an ihr vorbei — bei festem Versatz und nahem Ziel also durch ihren Rücken:
 * Der Gegner auf Bissweite war hinter der eigenen Figur nicht zu lesen. Nahes Ziel, breiterer Versatz.
 */
export function schulterSeite(abstand: number, arm: number, frei: number = SCHULTER_FREI, breit: number = SCHULTER_BREIT): number {
  return Math.max(SCHULTER_NAH, Math.min(breit, frei * (arm + abstand) / Math.max(abstand, 0.5)));
}

/**
 * D796: Zweikampfkamera (Schalter `?kampfkamera=nah`, Vorgabe aus). Gegen **einen** aufgeschalteten Gegner in Reichweite
 * rückt die Kamera von 6 auf 4,6 m heran und etwas weiter zur Seite. Gerechnet an Säule und Tierkörper: Auf 1,2 m sind
 * 15 statt 36 % des Wolfs verdeckt, auf 1,6 m 5 statt 19 %. Der Bildwinkel wird enger (55 → 46°): Das vergrössert, ohne
 * schräger zu blicken oder mehr zu verdecken — zusammen steht der Wolf rund 45 % grösser im Bild. Gegen mehrere bleibt der
 * weite Abstand — dort zählt, wer von der Seite kommt. `rahmen`: Anteil des Seitenversatzes, den der Blickpunkt mitgeht
 * (sonst 0,5) — im Bild geprüft: Mit 0,5 stand der Kampf im linken Drittel und rechts leere Wiese.
 */
export const ZWEIKAMPF = { arm: 4.6 / 6, ganzBis: 5, abAb: 9, frei: 0.8, breit: 2.6, winkel: 46, rahmen: 0.15, zug: 2.5 } as const;
/** Anteil 0…1 der Zweikampfkamera: ganz bis `ganzBis` m, weich aus bis `abAb` m. */
export function zweikampfAnteil(abstand: number | null, gegner: number): number {
  if (abstand === null || gegner !== 1) return 0;
  const t = Math.max(0, Math.min(1, (ZWEIKAMPF.abAb - abstand) / (ZWEIKAMPF.abAb - ZWEIKAMPF.ganzBis)));
  return t * t * (3 - 2 * t);
}
