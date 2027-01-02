/**
 * BRACHLAND — Stand der Überschwemmung am Wehr (D1367, D1813, `?flut=1`)
 *
 * Solange der Flussvater den Riegel verstopft, steht das Wasser am Spiegel aus `content/staubecken.json`. Ist er besiegt und das Feld frei, fällt es, bis
 * die Œn wieder in ihrem Bett läuft. Ein Zahlenpaar für alle: Wasserfläche, Schlammsaum, Wassertiefe der Figur, Höhe des Tiers und des
 * Treibholzes lesen es. Kein three.js; Shader bekommen das Feld selbst als Uniform (`flutPegel`).
 */
/** [0] Spiegel vor dem Sieg in Weltmetern (0: keine Flut), [1] so viele Meter ist er gesunken. */
export const FLUTPEGEL = new Float32Array(2);

/** D1813: Wie weit jedes Feld des Wehrs frei ist, 0 (verstopft) bis 1 (ganz frei), in der Reihenfolge von `wehr.felder`: Süden, Mitte, Norden. Der Pegel folgt nur hieraus. */
export const FELDOFFEN = new Float32Array(3);
/** D1813: So viele Kubikmeter je Sekunde laufen durch jedes Feld. Ist der See leer, bleibt der Bach. */
export const FELDSTROM = new Float32Array(3);
/** D1813: Sekunden seit dem Fallen des Flussvaters, von seiner eigenen Szene geführt; −1: niemand führt sie. Wasser und Leib laufen so nach einer Uhr. */
export const WEHRUHR = new Float32Array([-1]);
/** D1787: So viele Kubikmeter je Sekunde ziehen die alten Pumpen durch das mittlere Feld, solange der Flussvater lebt. `zieheFlutpegel` trägt sie in `FELDSTROM` ein. */
export const PUMPSTROM = new Float32Array(1);
/** Zulauf zum mittleren Durchlass: Halbkreis vor der Mauer, im Mittel 3,4 m tief. Tempo = `zugstaerke(Menge)` / Abstand, in m²/s; dieselbe Rechnung wie für die Stücke des Flussvaters (D1813). */
export const zugstaerke = (menge: number): number => menge / (Math.PI * 3.4);
/** D1813: 1, solange im mittleren Durchlass der geschlossene Wasserkörper läuft (`durchfluss.ts`); der flache Seespiegel setzt dort so lange aus. */
export const LOCHWASSER = new Float32Array(1);

/** D1813: Werte in `content/staubecken.json`. */
export interface Auslauf {
  /** Der See fällt um `tiefe`; am Ende fliesst der Bach noch so hoch (`bachhoehe`) über die Sohle des Durchlasses. Meter. */
  tiefe: number; bachhoehe: number;
  /** Abfluss über die Sohle: `beiwert` · Breite · Höhe^1,5, in m³/s. */
  beiwert: number;
  /** Lichte Weite eines Felds, wenn kein Betonwehr steht. */
  weite: number;
  /** Wasserfläche in m² vom vollen zum leeren See, in gleichen Schritten der Tiefe. */
  flaeche: readonly number[];
  /** Sekunden nach dem Fallen: ab `bruch` wird das Feld in `dauer` frei. Vorher quillt es ab `strahl` bis zum Anteil `spalt` durch. */
  felder: readonly { bruch: number; dauer: number; strahl?: number; spalt?: number }[];
}
export interface Flutstand { /** Sekunden seit dem Fallen. */ uhr: number; /** Sekunden seit dem Aufbau der Szene. */ seit: number; fertig: boolean }

const klemme = (v: number) => Math.max(0, Math.min(1, v));
/** Wie weit das Feld `i` nach `uhr` Sekunden frei ist. */
export function feldoffen(a: Auslauf, i: number, uhr: number): number {
  const f = a.felder[i], q = f.strahl === undefined ? 0 : klemme((uhr - f.strahl) / (f.bruch - f.strahl)), spalt = (f.spalt ?? 0) * q * q;
  return spalt + (1 - spalt) * klemme((uhr - f.bruch) / f.dauer);
}
/** Wasserfläche, wenn der See um `gesunken` Meter gefallen ist. */
export function seeflaeche(a: Auslauf, gesunken: number): number {
  const s = klemme(gesunken / a.tiefe) * (a.flaeche.length - 1), i = Math.min(a.flaeche.length - 2, Math.floor(s));
  return a.flaeche[i] + (a.flaeche[i + 1] - a.flaeche[i]) * (s - i);
}
/** Abfluss eines ganz freien Felds in m³/s bei `hoehe` Metern über dem späteren Bach. */
export const feldstrom = (a: Auslauf, weite: number, hoehe: number): number => a.beiwert * weite * (hoehe + a.bachhoehe) ** 1.5;

/** D1847: Vor dem Bruch bleibt der Spiegel stehen. Als Zufluss dient derselbe
 * Grundabfluss, den die Pegelrechnung für die drei offenen Felder abzieht.
 * Die Lücken im Verhau teilen ihn nach ihrer Kapazität A·v (m³/s).
 * Ist weniger Platz, geht höchstens diese Kapazität durch. */
export function spaltfuellung(a: Auslauf, weite: number, kapazitaet: number): number {
  return kapazitaet > 0 ? Math.min(1, a.felder.length * feldstrom(a, weite, 0) / kapazitaet) : 0;
}

/** Bei einem geladenen Sieg ist der Abfluss abgeschlossen. Ein Sieg im laufenden Spiel beginnt immer bei vollem Stau. */
export function anfangsstand(offen: boolean): Flutstand {
  return { uhr: 0, seit: 0, fertig: offen };
}

/**
 * Zieht den Pegel um `dt` Sekunden weiter; `true`, solange sich etwas bewegt. Was die Felder mehr abführen als den Bach, senkt den See:
 * erst schnell, dann immer langsamer. Fläche und Abfluss sind echte Masse, die Zeit ist nicht gerafft.
 */
export function zieheFlutpegel(stand: Flutstand, dt: number, offen: boolean, a: Auslauf, weite = a.weite): boolean {
  if (!offen) { stand.uhr = 0; stand.fertig = false; FLUTPEGEL[1] = 0; FELDOFFEN.fill(0); FELDSTROM.fill(0); FELDSTROM[1] = PUMPSTROM[0]; return false; }
  if (!stand.fertig) stand.uhr = Math.max(stand.uhr + dt, WEHRUHR[0]);
  let frei = 0; for (let i = 0; i < FELDOFFEN.length; i++) frei += FELDOFFEN[i] = stand.fertig ? 1 : feldoffen(a, i, stand.uhr);
  const mehr = frei * (feldstrom(a, weite, a.tiefe - FLUTPEGEL[1]) - feldstrom(a, weite, 0));
  if (!stand.fertig) FLUTPEGEL[1] += dt * mehr / seeflaeche(a, FLUTPEGEL[1]);
  const vorher = stand.fertig; if (a.tiefe - FLUTPEGEL[1] < .004) stand.fertig = true;
  if (stand.fertig) FLUTPEGEL[1] = a.tiefe;
  for (let i = 0; i < FELDSTROM.length; i++) FELDSTROM[i] = FELDOFFEN[i] * feldstrom(a, weite, a.tiefe - FLUTPEGEL[1]);
  return !vorher;
}
