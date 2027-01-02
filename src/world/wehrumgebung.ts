/**
 * BRACHLAND — Platz um das Betonwehr nach den Zielbildern (D1788, nur mit `?flut=1&wehrziel=1`)
 *
 * Unter dem Wehr liegt im Zielbild kein Gras: Jede Flut räumt die Narbe aus, übrig bleiben Geschiebe, Blöcke und angeschwemmtes Holz. Das Kiesbett ist eine
 * Fläche in `content/staubecken.json`; `feld.nass` trägt sie, Boden, Gras und Steine lesen sie wie an jedem Bachufer. Gelände, Wege und Wassertiefe bleiben.
 * Bäume in den beiden Blicken auf das Bauwerk fehlen samt ihrem Trefferkörper. Alles andere steht, wo es stand.
 */
import { mulberry, type PropInstanz } from './props.js';
import type { SaumInstanz } from './lesesteine.js';

export interface Umgebungsplan {
  /** Fläche in Spielmetern, Breite des ausgefransten Rands, Nässe darin (0 bis 1). */
  kiesbett: { umriss: readonly (readonly [number, number])[]; saum: number; nass: number };
  /** Kleine Steine ohne Trefferkörper: Anzahl, kleinste und grösste Breite in Metern. */
  steine: { zahl: number; von: number; bis: number };
  /** Steine in den zwei Bacharmen: Höchstzahl, so weit ragen sie höchstens heraus, so viele breiter als 75 cm je Arm. Ohne Trefferkörper. */
  wassersteine: { zahl: number; ueber: number; gross: number };
  /** Geröll in den Wehrfeldern, das nach dem Auslaufen die glatte Uferstufe bricht: Anzahl je Feld, kleinste und grösste Breite. Ohne Trefferkörper. */
  feldsteine: { zahl: number; von: number; bis: number };
  /** Blöcke: Ort, Modell aus `VARIANTEN.findling`, Größe. */
  bloecke: readonly (readonly [x: number, z: number, variante: number, groesse: number])[];
  /** Angeschwemmtes Holz: Ort, Modell aus `VARIANTEN.totholz`, Drehung, Größe. */
  holz: readonly (readonly [x: number, z: number, variante: number, drehung: number, groesse: number])[];
  /** Freies Wasser vor der Seeseite: Treibende Stämme, die hier liegen (`radius` um ihre Mitte) oder deren Leib auf der Fahrt näher als `fahrt` herankommt, entfallen in Bild und Kollision. */
  treibgut: { ort: readonly [number, number]; radius: number; fahrt: number };
  /** Zaunpfosten am Südufer: Ort, Höhe, Neigung in x und z je Meter. Ohne Trefferkörper. */
  pfosten: { stehend: readonly (readonly [x: number, z: number, hoch: number, ost: number, sued: number])[] };
  /** Ungemähtes Gras zwischen See und Weg: Mittellinie, halbe Breite, Höhe des Wuchses wie im Grasteppich. */
  ufergras: { linie: readonly (readonly [number, number])[]; breit: number; hoch: number };
  /** Getretener Weg auf der kartierten, hier ausgewaschenen Strasse: Mittellinie, halbe Breite. */
  schlammweg: { linie: readonly (readonly [number, number])[]; breit: number };
  /** Stammfüsse der Bäume, die vor dem Bauwerk stünden. */
  lichten: readonly (readonly [number, number])[];
}
const weich = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Abstand zum Rand der Fläche, innen positiv. */
function innen(ring: Umgebungsplan['kiesbett']['umriss'], x: number, z: number): number {
  let d = Infinity, drin = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i]!, [bx, bz] = ring[j]!, dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    d = Math.min(d, Math.hypot(x - ax - t * dx, z - az - t * dz)); if ((az > z) !== (bz > z) && x < ax + (z - az) * dx / dz) drin = !drin;
  }
  return drin ? d : -d;
}
/** Wie sehr der Ort zum Kiesbett gehört, 0 bis 1. Der Rand springt in Zungen vor und zurück, statt der Linie zu folgen. */
export function kiesanteil(plan: Umgebungsplan, x: number, z: number): number {
  const { umriss, saum } = plan.kiesbett, d = innen(umriss, x, z); if (d < -saum) return 0; if (d > 2 * saum) return 1;
  const zunge = .55 * Math.sin(x * .93 + 1.7 * Math.sin(z * .61)) + .30 * Math.sin(z * 2.1 - x * 1.4) + .15 * Math.sin(x * 4.3 + z * 3.7);
  return weich(-.35 * saum, .65 * saum, d + zunge * saum * .6);
}
function zurLinie(linie: readonly (readonly [number, number])[], x: number, z: number): number {
  let d = Infinity;
  for (let i = 1; i < linie.length; i++) { const [ax, az] = linie[i - 1]!, [bx, bz] = linie[i]!, dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); d = Math.min(d, Math.hypot(x - ax - t * dx, z - az - t * dz)); }
  return d;
}
/** Abstand zur Mitte des Schlammwegs in Metern. */
export const schlammabstand = (plan: Umgebungsplan, x: number, z: number) => zurLinie(plan.schlammweg.linie, x, z);
/** Wie sehr der Ort zum hohen Ufergras gehört, 0 bis 1. Auf dem getretenen Weg wächst es nicht. */
export function ufergras(plan: Umgebungsplan, x: number, z: number): number {
  const { linie, breit } = plan.ufergras, d = zurLinie(linie, x, z), tritt = plan.schlammweg.breit;
  return weich(tritt * .8, tritt * 1.5, schlammabstand(plan, x, z)) * (1 - weich(.45 * breit, breit, d + .5 * Math.sin(x * 1.3 + z * .7)));
}
/** Kleine Steine im Kiesbett, dicht am Wasser und in Bänken; liegen auf der gezeichneten Fläche. */
export function wehrsteine(plan: Umgebungsplan, hoehe: (x: number, z: number) => number, tiefe: (x: number, z: number) => number): SaumInstanz[] {
  const w = mulberry(178_800), aus: SaumInstanz[] = [], xs = plan.kiesbett.umriss.map(p => p[0]), zs = plan.kiesbett.umriss.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), { zahl, von, bis } = plan.steine;
  for (let i = 0; i < zahl * 6 && aus.length < zahl; i++) {
    const x = x0 + w() * (x1 - x0), z = z0 + w() * (z1 - z0), los = w(), breite = von + (bis - von) * w() ** 3.2, hoch = breite * (.38 + .28 * w()), winkel = w() * 6.28, schmal = .55 + .4 * w();
    const bank = .5 + .5 * Math.sin(x * .8 + 1.3 * Math.sin(z * .9)); if (los > kiesanteil(plan, x, z) * (.35 + .65 * bank)) continue;
    const t = tiefe(x, z); if (t > hoch + .1) continue;
    aus.push({ art: 0, x, y: hoehe(x, z) - hoch * .25, z, winkel, breite, hoehe: hoch, tiefe: breite * schmal });
  }
  return aus;
}
/**
 * Steine, die auf dem Bachgrund stehen und aus dem Wasser schauen. Wo es flach ist, liegen sie dicht, im Kolk unter den Strahlen stehen einzelne grosse Blöcke.
 * Eigener Würfel: Die Steine im Kies bleiben, wo sie sind. Vor der Mitte der Felder steht kein grosser Block, dort führt nach dem Bruch der Weg durch. `achse`: x der Mauer.
 */
export function wassersteine(plan: Umgebungsplan, hoehe: (x: number, z: number) => number, tiefe: (x: number, z: number) => number, achse: number, felder: readonly number[]): SaumInstanz[] {
  const w = mulberry(178_801), aus: SaumInstanz[] = [], { umriss } = plan.kiesbett, xs = umriss.map(p => p[0]), zs = umriss.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), { zahl, ueber, gross } = plan.wassersteine, grosse = [0, 0];
  for (let i = 0; i < zahl * 60 && aus.length < zahl; i++) {
    const x = x0 + w() * (x1 - x0), z = z0 + w() * (z1 - z0), los = w(), rag = .04 + ueber * w() ** 1.5, form = 1.05 + .6 * w(), winkel = w() * 6.28, schmal = .65 + .3 * w(), t = tiefe(x, z), ab = x - achse;
    if (t < .04 || t > 1.3 || ab < 1.7 || kiesanteil(plan, x, z) < .1) continue;
    const hoch = t + rag, breite = Math.max(.16, hoch * form), arm = z > (z0 + z1) / 2 ? 0 : 1; if (los > (t < .35 ? 1 : t < .7 ? .4 : .2)) continue;
    if (breite > 1.25 || breite > .75 && (grosse[arm]! >= gross || felder.some(m => ab < 5 && Math.abs(z - m) < breite / 2 + .55))) continue;
    if (aus.some(s => Math.hypot(s.x - x, s.z - z) < .46 * (s.breite + breite))) continue;
    if (breite > .75) grosse[arm]!++;
    aus.push({ art: 0, x, y: hoehe(x, z) - .05 * hoch, z, winkel, breite, hoehe: hoch * 1.05, tiefe: breite * schmal });
  }
  return aus;
}
/**
 * Geröll auf der Sohle und an der Böschung in den Feldern. Vor dem Bruch liegt es unter dem Stau, danach bricht es die Stufe zwischen Seegrund und Bach. Am steilen Hang liegt es dicht und steckt tiefer,
 * auf dem Weg durch die Feldmitte bleibt es klein. Eigener Würfel; `achse`: x der Mauer, `weite`: lichte Weite.
 */
export function feldsteine(plan: Umgebungsplan, hoehe: (x: number, z: number) => number, achse: number, felder: readonly number[], weite: number): SaumInstanz[] {
  const w = mulberry(178_802), { zahl, von, bis } = plan.feldsteine;
  return felder.flatMap(m => { const aus: SaumInstanz[] = [];
    for (let i = 0; i < zahl * 30 && aus.length < zahl; i++) {
      const ab = -3.4 + 5 * w(), q = (w() * 2 - 1) * (weite / 2 - .12), los = w(), x = achse + ab, z = m + q, y = hoehe(x, z), hang = Math.min(1.6, Math.hypot(hoehe(x + .3, z) - hoehe(x - .3, z), hoehe(x, z + .3) - hoehe(x, z - .3)) / .6), breite = von + (bis - von) * w() ** 2.4, hoch = breite * (.5 + .3 * w()), winkel = w() * 6.28, schmal = .6 + .35 * w();
      if (los > .22 + .6 * hang || breite > .34 && Math.abs(q) < .9 + breite / 2 || Math.abs(q) + breite / 2 > weite / 2 || aus.some(s => Math.hypot(s.x - x, s.z - z) < .4 * (s.breite + breite))) continue;
      aus.push({ art: 0, x, y: y - hoch * (.25 + .2 * Math.min(1, hang)), z, winkel, breite, hoehe: hoch, tiefe: breite * schmal });
    } return aus; });
}
/** Bestand am Wehr: ohne die Bäume vor dem Bauwerk und ohne Büsche im Kies, dazu Blöcke und Treibholz. Reihenfolge und Lage aller übrigen bleiben. */
export function wehrbestand(plan: Umgebungsplan, props: readonly PropInstanz[], hoehe: (x: number, z: number) => number): PropInstanz[] {
  const weg = (p: PropInstanz) => { const [x, , z] = p.position;
    if (p.art === 'nadelbaum' || p.art === 'laubbaum') return plan.lichten.some(([a, b]) => Math.hypot(x - a, z - b) < .3);
    return p.art !== 'findling' && p.art !== 'totholz' && kiesanteil(plan, x, z) > .4; };
  const aus = props.filter(p => !weg(p));
  plan.bloecke.forEach(([x, z, variante, skalierung], i) => aus.push({ art: 'findling', variante, skalierung, drehung: i * 2.399, position: [x, hoehe(x, z) - .1 * skalierung, z] }));
  for (const [x, z, variante, drehung, skalierung] of plan.holz) aus.push({ art: 'totholz', variante, skalierung, drehung, position: [x, hoehe(x, z), z] });
  return aus;
}
