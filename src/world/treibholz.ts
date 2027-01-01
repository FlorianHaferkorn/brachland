/**
 * BRACHLAND — Treibholz der Überschwemmung (D1367, `?flut=1`)
 *
 * Ganze Stämme mit Rinde, Wurzelteller und Bruch. Am Riegel haben sie sich zum Verhau verkeilt, davor liegen andere im Wasser an, weitere
 * treiben mit dem Strom herunter und stauen sich dort. Jeder Stamm ist ein Stab aus zwei Enden: Beide sinken mit dem Pegel, bis sie auf Grund
 * oder auf dem Holz darunter liegen. Kein three.js; gezeichnet wird in `scenes/Flutholz.tsx`, die Kreise für die Kollision kommen von hier.
 */
import { PHYSIK, PHYSIK_AKTIV } from '../engine/physik.js';
import { stammlage, treibtempo } from '../engine/wasserphysik.js';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';
import { mulberry } from './props.js';
import { anWeidenplatz, WEIDENPLATZ } from './bauwerke.js';

export type Punkt3 = [x: number, y: number, z: number];
/** `bruch` und `moder`: Stamm; `wurzel`: Wurzelteller am dicken Ende `a`; `ast`: Geäst; `stab`: dünner Zweig. */
export type Holzart = 'bruch' | 'moder' | 'wurzel' | 'ast' | 'stab';
export interface Treibstamm {
  art: Holzart; /** Dickes Ende. */ a: Punkt3; b: Punkt3; r: number; /** Drehung um die Längsachse. */ rolle: number;
  /** So hoch über dem Grund kommen die Enden zu liegen, wenn das Wasser weg ist. */ ruht: [number, number];
  /** Er liegt im Wasser und wiegt sich. */ schwimmt: boolean;
  /** D1788: Klemmt in einem Wehrfeld und reisst mit ihm. Teile desselben Stamms teilen sich den Eintrag: Feld wie in `FELDOFFEN`, Mitte des Stamms, zwei Würfel. */
  bricht?: Holzbruch;
  /** Alle Teile desselben Baums teilen sich eine Fahrt. */
  weg?: { von: [number, number]; nach: [number, number]; dauer: number; versatz: number; fahrt?: Treibfahrt };
}

export interface Holzbruch { feld: number; mitte: Punkt3; los: number; quer: number }

/** Zwangsführung längs der freien Bahn. Restweg in m, Tempo in m/s, Masse in kg. */
interface Treibfahrt {
  ux: number; uz: number; rest: number; tempo: number; strom: number; masse: number; widerstand: number;
}

function treibfahrt(weg: NonNullable<Treibstamm['weg']>, r: number, a: Punkt3, b: Punkt3): Treibfahrt {
  const x = weg.nach[0] - weg.von[0], z = weg.nach[1] - weg.von[1], strecke = Math.hypot(x, z);
  const ux = x / strecke, uz = z / strecke, dx = b[0] - a[0], dz = b[2] - a[2];
  const laenge = Math.hypot(dx, dz), masse = PHYSIK.holzdichte * Math.PI * r * r * laenge;
  const strom = strecke / weg.dauer;
  // Projektion unter Wasser normal zur Bahn. Stirnfläche nach Archimedes,
  // dazu der quer angeströmte Teil des Mantels. k = ρ cw A / (2m) in 1/m.
  const stirn = masse / (PHYSIK.wasserdichte * laenge);
  const flaeche = stirn * Math.abs(ux * dx + uz * dz) / laenge + (r - stammlage(r)!) * Math.abs(ux * dz - uz * dx);
  const widerstand = PHYSIK.wasserdichte * PHYSIK.holzCw * flaeche / (2 * masse);
  return { ux, uz, rest: strecke * (1 - weg.versatz), tempo: strom, strom, masse, widerstand };
}

/** Ein Schritt je Stamm vor der Schwimmbewegung. Wurzel und Äste folgen starr.
 * Nach einem Anstoß beschleunigt der quadratische Wasserwiderstand den Stamm wieder. */
export function treibschritt(holz: readonly Treibstamm[], dt: number, gefallen: number): void {
  for (const h of holz) {
    const f = h.weg?.fahrt;
    if (!f || (h.art !== 'bruch' && h.art !== 'moder')) continue;
    if (gefallen > 0 || f.rest === 0) { f.tempo = 0; continue; }
    const v = f.strom - f.tempo, k = f.widerstand;
    f.rest = Math.max(0, f.rest - f.strom * dt + Math.sign(v) * Math.log1p(k * Math.abs(v) * dt) / k);
    f.tempo = f.rest === 0 ? 0 : f.strom - v / (1 + k * Math.abs(v) * dt);
  }
}

/** Schulterkreis gegen die aktuelle Stammachse mit runden Enden.
 * Aktive Schwimmzüge weichen am Holz aus, passive Fahrt stößt unelastisch an.
 * Die Bahn nimmt den Querimpuls auf, der Verhau hält angelangte Stämme fest. */
export function holzkontakt(holz: readonly Treibstamm[], x: number, z: number, fuss: number, kopf: number,
  radius: number, masse: number, drift: { x: number; z: number }, auslauf?: HoehenFeld): [number, number] {
  // Auch an der Gabel zwischen Wurzelteller und Stamm beide Abstände einhalten.
  for (let i = 0; i < 8; i++) {
    let kontakt = false;
    for (const h of holz) {
      const f = h.weg?.fahrt;
      if (!f) continue;
      const dx = h.b[0] - h.a[0], dz = h.b[2] - h.a[2], lang2 = dx * dx + dz * dz;
      const ax = h.a[0] - f.ux * f.rest, az = h.a[2] - f.uz * f.rest;
      const t = lang2 ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / lang2)) : 0;
      const rx = x - ax - t * dx, rz = z - az - t * dz, abstand = Math.hypot(rx, rz), soll = h.r + radius;
      if (abstand >= soll - 1e-10) continue;
      let ya = h.a[1], yb = h.b[1];
      if (auslauf?.staubecken) {
        // Beim Auslaufen halten das örtliche Bachbett und der Grund die Enden auf.
        const bx = ax + dx, bz = az + dz;
        ya = endhoehe(ya, auslauf.staubecken.gefallen(ax, az), hoeheAufFlaeche(auslauf, ax, az), h.ruht[0]);
        yb = endhoehe(yb, auslauf.staubecken.gefallen(bx, bz), hoeheAufFlaeche(auslauf, bx, bz), h.ruht[1]);
      }
      const y = ya + t * (yb - ya);
      if (kopf < y - h.r || fuss > y + h.r) continue;
      // Bei einem Einstieg genau auf der Achse zur stromabwärtigen Seite ausweichen.
      const seite = (dx * f.uz - dz * f.ux < 0 ? -1 : 1) / Math.sqrt(lang2 || 1);
      const nx = abstand > 1e-10 ? rx / abstand : lang2 ? -dz * seite : f.ux;
      const nz = abstand > 1e-10 ? rz / abstand : lang2 ? dx * seite : f.uz;
      x += nx * (soll - abstand);
      z += nz * (soll - abstand);
      kontakt = true;
      const entlang = f.ux * nx + f.uz * nz;
      const naeherung = f.tempo * entlang - drift.x * nx - drift.z * nz;
      if (naeherung <= 0) continue;
      const frei = f.rest > 0 && !auslauf;
      const impuls = naeherung / (1 / masse + (frei ? entlang ** 2 / f.masse : 0));
      drift.x += nx * impuls / masse;
      drift.z += nz * impuls / masse;
      if (frei) f.tempo -= entlang * impuls / f.masse;
    }
    if (!kontakt) break;
  }
  return [x, z];
}
/** Länge und Halbmesser der Modelle im Grundmass, in Metern. */
export const HOLZMASS: Record<Exclude<Holzart, 'stab'>, { lang: number; r: number }> = { bruch: { lang: 4.13, r: .22 }, moder: { lang: 3.14, r: .14 }, wurzel: { lang: 1.2, r: 1.05 }, ast: { lang: 1.9, r: .14 } };

/** Abstand, ab dem ein Ort nicht mehr dem Tier gehört: Rinne samt Heck und Kolk. */
export function beimTier(feld: HoehenFeld, x: number, z: number, luft: number): boolean {
  const { rinne, wende } = feld.staubecken!.plan, ux = rinne.bis[0] - rinne.von[0], uz = rinne.bis[1] - rinne.von[1], t = Math.max(-.25, Math.min(1, ((x - rinne.von[0]) * ux + (z - rinne.von[1]) * uz) / (ux * ux + uz * uz)));
  return Math.hypot(x - rinne.von[0] - ux * t, z - rinne.von[1] - uz * t) < 3.1 + luft || Math.hypot(x - wende.ort[0], z - wende.ort[1]) < wende.radius * .62 + luft;
}

/**
 * D1786, D1788: Stämme je Aussenfeld, kreuz und quer wie auf der Rückseite des Zielbilds. Anteile: `s` quer von −1 (Nord) bis 1 (Süd), `h` Meter unter dem Spiegel, `ab` hinter der Achse.
 * Vier Lagen hintereinander, damit sich Stämme kreuzen, ohne sich zu durchdringen; jeder klemmt an einer Pfeilerwange, steht am Grund oder liegt an einem anderen an.
 * Was unter Kopfhöhe liegt, bleibt dicht am alten Verhau: Die Trefferkörper ändern sich nicht.
 */
const KREUZ: readonly { a: Punkt3; b: Punkt3; r: number; wurzel?: true; /** Im Nordfeld reicht das Ufer höher hinauf, unten ist weniger Platz. */ nur?: 'sued' | 'nord' }[] = [
  { a: [-1, 1.05, .64], b: [1, -.4, .64], r: .25 }, { a: [-1, 2.2, .66], b: [1, .95, .66], r: .27, nur: 'sued' }, { a: [-1, 1.66, .66], b: [1, 1.45, .66], r: .25, nur: 'nord' },
  { a: [-1, 3.35, .66], b: [1, 2.35, .66], r: .26, nur: 'sued' }, { a: [-.35, 2.95, .66], b: [1, 2.3, .66], r: .24, nur: 'nord' },
  { a: [-1, -.5, 1.12], b: [1, 1.4, 1.12], r: .23 }, { a: [-1, 1.55, 1.15], b: [1, 3.3, 1.15], r: .25 },
  { a: [-.58, .15, 1.98], b: [1, 2.05, 1.64], r: .29, wurzel: true }, { a: [1, -.5, 1.42], b: [.1, .3, 1.42], r: .15, nur: 'sued' }, { a: [.1, .3, 1.42], b: [1, -.5, 1.42], r: .15, wurzel: true, nur: 'nord' }, { a: [.1, -.55, 2.15], b: [.28, 9, 2.12], r: .16 },
  { a: [-1, 3.55, 1.6], b: [.9, 2.95, 1.6], r: .22, nur: 'sued' }, { a: [-.15, 3.1, 1.6], b: [1, 2.45, 1.6], r: .2, nur: 'nord' }, { a: [-.25, 1.75, 1.53], b: [-1, 2.55, 1.53], r: .15, wurzel: true, nur: 'sued' },
];

/**
 * D1786: Angeschwemmtes auf dem Verhau vor dem Südfeld, beides starr. `ort`: ab, Höhe über dem Spiegel, Abstand von der Feldmitte; `quer` und `hoch` spannen die Platte auf.
 * `sinkt`: So weit fällt sie beim Auslaufen als Ganzes, bis sie auf dem gesackten Holz liegt.
 */
export interface Treibplatte { ort: Punkt3; quer: Punkt3; hoch: Punkt3; sinkt: number }
const PLATTE = { gatter: { ort: [-4.05, .05, .55], gier: .15, roll: .26, lehn: .5, breit: 1.9, lang: 1.1 }, dach: { ort: [-2.75, .72, 1.15], gier: -.3, roll: -.2, lehn: .95, breit: 1.4, lang: 1.3 } } as const;
export function treibplatte(feld: HoehenFeld, art: keyof typeof PLATTE): Treibplatte | undefined {
  const becken = feld.staubecken, W = becken?.plan.wehr; if (!becken || !W) return;
  const t = PLATTE[art], [ax] = becken.plan.damm.linie[0]!, S = becken.spiegel, m = Math.max(...W.felder), cg = Math.cos(t.gier), sg = Math.sin(t.gier), cr = Math.cos(t.roll), sr = Math.sin(t.roll), cl = Math.cos(t.lehn), sl = Math.sin(t.lehn);
  // `quer` läuft nach Süden, `hoch` lehnt talwärts an; `roll` dreht beide in der Plattenebene.
  const q: Punkt3 = [sg, 0, cg], h: Punkt3 = [cg * sl, cl, -sg * sl], quer = q.map((v, i) => v * cr + h[i]! * sr) as Punkt3, hoch = h.map((v, i) => v * cr - q[i]! * sr) as Punkt3, ort: Punkt3 = [ax + t.ort[0], S + t.ort[1], m + t.ort[2]];
  let sinkt = Infinity, tief = Infinity;
  for (const [a, b] of [[-.5, 0], [.5, 0], [-.5, 1], [.5, 1]] as const) { const p = ort.map((v, i) => v + quer[i]! * a * t.breit + hoch[i]! * b * t.lang) as Punkt3; tief = Math.min(tief, p[1]); sinkt = Math.min(sinkt, p[1] - hoeheAufFlaeche(feld, p[0], p[2]) - .06, becken.senkbar(p[0], p[2])); }
  return { ort, quer, hoch, sinkt: Math.max(0, sinkt - .7 * Math.max(0, tief - S)) };
}
/** Stammstück Gatter: fünf Latten auf zwei Pfosten, eine Strebe. Nutzt die Stäbe des Treibholzes und fällt starr. */
function gatter(feld: HoehenFeld): Treibstamm[] {
  const p = treibplatte(feld, 'gatter'); if (!p) return [];
  const { breit, lang } = PLATTE.gatter, am = (a: number, b: number, vor = 0): Punkt3 => p.ort.map((v, i) => v + p.quer[i]! * a * breit + p.hoch[i]! * b * lang + (i === 0 ? -vor : 0)) as Punkt3, ruht = (q: Punkt3) => q[1] - p.sinkt - hoeheAufFlaeche(feld, q[0], q[2]);
  const latte = (a: Punkt3, b: Punkt3, r: number): Treibstamm => ({ art: 'stab', a, b, r, rolle: 0, ruht: [ruht(a), ruht(b)], schwimmt: false });
  return [...[.06, .27, .48, .7, .93].map((h, i) => latte(am(-.52, h), am(i === 3 ? .18 : .52, h + (i === 3 ? -.05 : 0)), .058)), ...[-.44, .44].map(a => latte(am(a, -.08, .06), am(a, 1.06, .06), .078)), latte(am(-.42, .05, .05), am(.42, .95, .05), .055)];
}
/** Sparren und Latten unter dem Dachstück (`wehrziel.ts#dachstueck`), auf einer Seite abgebrochen. */
function dachlatten(feld: HoehenFeld): Treibstamm[] {
  const p = treibplatte(feld, 'dach'); if (!p) return [];
  const { breit, lang } = PLATTE.dach, am = (a: number, b: number): Punkt3 => p.ort.map((v, i) => v + p.quer[i]! * a * breit + p.hoch[i]! * b * lang + (i === 1 ? -.07 : 0)) as Punkt3, ruht = (q: Punkt3) => q[1] - p.sinkt - hoeheAufFlaeche(feld, q[0], q[2]);
  return ([[-.38, -.1, -.38, 1.12, .05], [.06, -.06, .06, 1.2, .05], [.44, .02, .44, 1.06, .05], [-.6, .3, .58, .3, .025], [-.55, .72, .7, .72, .025]] as const).map(([a0, b0, a1, b1, r]) => { const a = am(a0, b0), b = am(a1, b1); return { art: 'stab', a, b, r, rolle: 0, ruht: [ruht(a), ruht(b)], schwimmt: false }; });
}

/** Kürzester Abstand in der Draufsicht vom Punkt zur Strecke a–b. */
const zurStrecke = (x: number, z: number, ax: number, az: number, bx: number, bz: number): number => { const lx = bx - ax, lz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * lx + (z - az) * lz) / (lx * lx + lz * lz || 1))); return Math.hypot(ax + lx * t - x, az + lz * t - z); };

/** Ohne Physikprobe pendelt ein treibender Stamm: Drehwinkel beim Anteil `s` der Fahrt, `rest` des Wegs noch vor sich. Auch `scenes/Flutholz.tsx` zeichnet so. */
export const pendel = (versatz: number, s: number, rest: number): number => rest * 1.4 * Math.sin(versatz * 20 + s * 3);

/** Mittellinie eines treibenden Stamms (halb `dx`, `dz`) über seine ganze Fahrt: wie gezeichnet (pendelnd) und wie mit Physikprobe (ab `versatz`, gerade). */
export function treibbahn(weg: NonNullable<Treibstamm['weg']>, dx: number, dz: number, stufen = 1000): [number, number, number, number][] {
  const { von, nach, versatz } = weg, aus: [number, number, number, number][] = [];
  for (let i = 0; i <= stufen; i++) {
    const rest = i / stufen, x = nach[0] + (von[0] - nach[0]) * rest, z = nach[1] + (von[1] - nach[1]) * rest, w = pendel(versatz, 1 - rest ** .8, rest), c = Math.cos(w), s = Math.sin(w), ex = dx * c - dz * s, ez = dx * s + dz * c;
    aus.push([x - ex, z - ez, x + ex, z + ez]);
    if (rest <= 1 - versatz) aus.push([x - dx, z - dz, x + dx, z + dz]);
  }
  return aus;
}

/** D1817: Kein treibender Stamm fährt durch die Weide. Nur der Anfang des Wegs rückt quer, gerade so weit, dass auf dem ganzen Weg 5 cm Luft bleiben;
 * Ziel, Dauer und Versatz bleiben. Gibt es keinen freien Weg, fällt der Stamm weg (an seiner Ruhelage steckte er in drei anderen). `dx`, `dz`: halber Stamm. `frei` prüft den neuen Weg wie beim Erzeugen. */
function umDieWeide(weg: NonNullable<Treibstamm['weg']>, dx: number, dz: number, r: number, frei: (vx: number, vz: number) => boolean): Treibstamm['weg'] {
  const W = WEIDENPLATZ!.stamm, [mx, mz] = W.mitte, [nx, nz] = weg.nach;
  const luft = (vx: number, vz: number) => { let kurz = Infinity; for (const [ax, az, bx, bz] of treibbahn({ ...weg, von: [vx, vz] }, dx, dz)) kurz = Math.min(kurz, zurStrecke(mx, mz, ax, az, bx, bz)); return kurz - r - W.r; };
  const [x, z] = weg.von, lang = Math.hypot(nx - x, nz - z), qx = (z - nz) / lang, qz = (nx - x) / lang;
  if (luft(x, z) >= .05) return weg;
  for (let k = .05; k < 40; k += .05) for (const s of [k, -k]) { const vx = x + qx * s, vz = z + qz * s; if (luft(vx, vz) >= .05 && frei(vx, vz)) return { ...weg, von: [vx, vz] }; }
  return undefined;
}

/** `ohneFeld`: In diesem Durchlass des Wehrs klemmt kein Holz, weil dort der lange Flussvater steckt (D1781). `ziel`: dazu die schrägen Stämme nach dem Zielbild (D1786). */
export function treibholz(feld: HoehenFeld, ohneFeld?: number, ziel = false): Treibstamm[] {
  const becken = feld.staubecken, V = becken?.plan.verhau; if (!becken || !V) return [];
  const S = becken.spiegel, { damm: { linie }, umriss } = becken.plan, zuf = mulberry(136_701), aus: Treibstamm[] = [], boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
  const auf = (a: Punkt3, b: Punkt3, t: number): Punkt3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  /** Ein Stamm mit Ästen, auf Wunsch mit Wurzelteller. `hub`: So viel davon liegt auf anderem Holz auf und bleibt nach dem Auslaufen stehen. */
  const baum = (a: Punkt3, b: Punkt3, r: number, wurzel: boolean, schwimmt: boolean, weg?: Treibstamm['weg']) => {
    const ruht: [number, number] = [r * .8 + Math.max(0, a[1] - S) * .7, r * .6 + Math.max(0, b[1] - S) * .7], teil = { schwimmt, ...(weg && { weg }) };
    if (PHYSIK_AKTIV && schwimmt) {
      // Ein Vollzylinder mit einheitlicher mittlerer Dichte. Geäst und
      // Wurzelteller übernehmen seinen Versatz als starre Anbauten.
      a[1] = b[1] = S + stammlage(r)!;
      ruht[0] = ruht[1] = r;
    }
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (PHYSIK_AKTIV && weg) weg.fahrt = treibfahrt(weg, r, a, b);
    aus.push({ art: zuf() < .62 ? 'bruch' : 'moder', a, b, r, rolle: zuf() * 6.28, ruht, ...teil });
    if (wurzel) { const k = r * 3.1 / HOLZMASS.wurzel.r, t = k * .35 / l; aus.push({ art: 'wurzel', a: auf(a, b, -t), b: auf(a, b, t), r: k * HOLZMASS.wurzel.r, rolle: zuf() * 6.28, ruht: [ruht[0], ruht[0]], ...teil }); }
    // Zum dünnen Ende hin sitzt noch Geäst, meist unter dem Stamm gebrochen, oben ragt es heraus.
    if (zuf() < .6) { const t = .55 + .35 * zuf(), m = auf(a, b, t), w = zuf() * 6.28, q = 1.1 + 1.3 * zuf(), e: Punkt3 = [m[0] + Math.cos(w) * q, m[1] + .35 + .6 * zuf(), m[2] + Math.sin(w) * q]; aus.push({ art: 'ast', a: m, b: e, r: .1 + .05 * zuf(), rolle: zuf() * 6.28, ruht: [ruht[0], ruht[0] + e[1] - m[1]], ...teil }); }
  };
  const [ax, az] = linie[0], [bx, bz] = linie[1], lang = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / lang, tz = (bz - az) / lang, frei = (a: Punkt3, b: Punkt3, luft: number) => ![0, .2, .4, .6, .8, 1].some(t => { const q = auf(a, b, t); return beimTier(feld, q[0], q[2], luft); });
  /** D1780: Schiebt einen Stamm gegen den Strom, bis er vor der Mauer liegt. */
  const vorMauer = (a: Punkt3, b: Punkt3, vor: number) => { const ab = Math.max(...[a, b].map(p => (p[0] - ax) * -tz + (p[2] - az) * tx)); if (ab > -vor) for (const p of [a, b]) { p[0] += tz * (ab + vor); p[2] -= tx * (ab + vor); } };
  // Der Verhau: hinten hoch, zum Wasser hin flach; jeder Stamm liegt auf denen darunter.
  for (let s0 = 0; s0 < lang; s0 += 2.2) {
    const mx = ax + tx * (s0 + 1.1), mz = az + tz * (s0 + 1.1), rand = Math.min(1, Math.min(s0, lang - s0) / 9 + .25);
    if (!((becken.riegel(mx, mz)?.hoch ?? -9) > boden(mx, mz) - .06)) continue;
    for (let k = 0; k < V.lagen; k++) {
      const u = (k + zuf() * .7) / V.lagen, ab = .7 - (V.tief + .7) * u ** 1.4, y = S + V.hoch * (1 - u) ** 1.3 * (.65 + .5 * zuf()) * rand, r = .17 + .21 * zuf() ** 1.6, l = 4.6 + 13 * (r - .17) + 3 * zuf(), steil = zuf() < .22;
      const w = (zuf() - .5) * (steil ? 2.4 : 1.1) + (zuf() < .5 ? Math.PI : 0), dx = tx * Math.cos(w) - tz * Math.sin(w), dz = tz * Math.cos(w) + tx * Math.sin(w), px = mx - tz * ab, pz = mz + tx * ab, nick = steil ? .3 + .35 * zuf() : (zuf() - .5) * .16;
      const a: Punkt3 = [px - dx * l / 2, Math.max(S - r * .5, y - l / 2 * nick), pz - dz * l / 2], b: Punkt3 = [px + dx * l / 2, Math.max(S - r * .6, y + l / 2 * nick), pz + dz * l / 2];
      if (V.vor) vorMauer(a, b, V.vor);
      if (frei(a, b, .3)) baum(a, b, r, zuf() < .3, false);
      // Zweige klemmen dazwischen.
      for (let i = 0; i < 12; i++) { const w1 = zuf() * 6.28, l1 = .6 + 2.2 * zuf() ** 1.4, q = ab + (zuf() - .5) * 1.6, sx = mx - tz * q + tx * (zuf() - .5) * 2.2, sz = mz + tx * q + tz * (zuf() - .5) * 2.2, y1 = Math.max(S, y - .3 * zuf()), c: Punkt3 = [sx, y1, sz], d: Punkt3 = [sx + Math.cos(w1) * l1, y1 + (zuf() - .3) * .9, sz + Math.sin(w1) * l1]; if (V.vor) vorMauer(c, d, V.vor); if (frei(c, d, .2)) aus.push({ art: 'stab', a: c, b: d, r: .012 + .035 * zuf() ** 2, rolle: 0, ruht: [.05 + (y1 - S) * .7, .05 + Math.max(0, d[1] - S) * .7], schwimmt: false }); }
    }
  }
  // Im Wasser davor: Die meisten liegen schon an, der Rest kommt noch den Strom herunter.
  const x0 = Math.min(...umriss.map(p => p[0])), z0 = Math.min(...umriss.map(p => p[1])), z1 = Math.max(...umriss.map(p => p[1]));
  const tief = (x: number, z: number, soll: number, luft: number) => (becken.tiefe(x, z) ?? 0) >= soll && !beimTier(feld, x, z, luft);
  const tiefgangJeRadius = PHYSIK_AKTIV ? 1 - stammlage(1)! : 0;
  for (let versuch = 0, n = 0; versuch < V.treiber * 60 && n < V.treiber; versuch++) {
    const wandert = n % 3 === 0, vorn = ax - V.tief - 1, x = wandert ? vorn - 5 * zuf() : ax - (ax - x0) * zuf() ** 2.6 - 2, z = z0 + (z1 - z0) * zuf(), r = .13 + .2 * zuf() ** 1.5, l = 3.4 + 14 * (r - .13) + 2.5 * zuf(), w = wandert ? Math.PI / 2 + (zuf() - .5) * 1.2 : zuf() * 6.28, dx = Math.cos(w) * l / 2, dz = Math.sin(w) * l / 2;
    const tiefgang = r * tiefgangJeRadius, zielTiefe = Math.max(.5, tiefgang), mindesttiefe = Math.max(.45, tiefgang);
    if ([-1, -.5, 0, .5, 1].some(t => !tief(x + dx * t, z + dz * t, zielTiefe, 1.4))) continue;
    let weg: Treibstamm['weg'], faellt = false;
    /** Auf ganzer Länge Wasser unter dem Stamm, und nicht über das Tier. */
    const fahrbar = (vx: number, vz: number): boolean => {
      let gut = true;
      for (let t = 0; t <= 1 && gut; t += .025) {
        const mx = x + (vx - x) * t, mz = z + (vz - z) * t;
        gut = tief(mx, mz, mindesttiefe, l / 2 + .4);
        if (PHYSIK_AKTIV && gut) gut = tief(mx-dx, mz-dz, mindesttiefe, r) && tief(mx+dx, mz+dz, mindesttiefe, r);
      }
      return gut;
    };
    if (wandert) {
      // Der Weg herunter braucht auf ganzer Länge Wasser unter dem Stamm und führt nicht über das Tier.
      for (let k = 0; k < 30 && !weg; k++) {
        const f = 45 + 35 * zuf(), q = 2.6 + .5 * zuf(), vx = x + Math.cos(q) * f, vz = z + Math.sin(q) * f;
        const gut = fahrbar(vx, vz);
        const tempo = PHYSIK_AKTIV ? treibtempo(x-vx,z-vz) : .19;
        if (gut && tempo > 0) weg = { von: [vx, vz], nach: [x, z], dauer: f / tempo, versatz: zuf() };
      }
      if (!weg) continue;
      if (WEIDENPLATZ) { const um = umDieWeide(weg, dx, dz, r, fahrbar); faellt = !um; weg = um ?? weg; }
    }
    n++;
    // Ohne Physikprobe liegt das Wurzelende tiefer.
    const vorher = aus.length;
    baum([x - dx, S - r * .34, z - dz], [x + dx, S - r * .16, z + dz], r, zuf() < .42, true, weg);
    // D1817: Ein Stamm ohne freien Weg wird trotzdem gewürfelt und dann samt Wurzel und Geäst verworfen, damit alles andere gleich bleibt.
    if (faellt) aus.length = vorher;
  }
  // D1780: Verklausung. In jedem Durchlass klemmen Stämme zwischen den Pfeilern übereinander; sie bleiben auch ohne Wasser stehen.
  const W = becken.plan.wehr, wurf = mulberry(172_602), vorher = aus.length;
  for (const m of W?.felder ?? []) for (let y = Math.min(boden(ax + 1.1, m), S - 2) - .1; y < S + .35;) {
    const r = .15 + .17 * wurf() ** 1.3, halb = W!.weite / 2 - .04, seite = wurf() < .5 ? 1 : -1, ab = [.62 + .75 * wurf(), .62 + .75 * wurf()], nick = (wurf() - .5) * (wurf() < .35 ? 2.6 : .9);
    const a: Punkt3 = [ax + ab[0], y + r - nick / 2, m + seite * halb], b: Punkt3 = [ax + ab[1], y + r + nick / 2, m - seite * halb], fest = (p: Punkt3) => Math.max(0, p[1] - boden(p[0], p[2])) + .01;
    aus.push({ art: wurf() < .6 ? 'bruch' : 'moder', a, b, r, rolle: wurf() * 6.28, ruht: [fest(a), fest(b)], schwimmt: false });
    for (let i = 0; i < 5; i++) { const t = .1 + .8 * wurf(), c = auf(a, b, t), l = .5 + 1.1 * wurf(), d: Punkt3 = [c[0] + .25 + .5 * wurf(), c[1] + (wurf() - .35) * l, Math.max(m - halb, Math.min(m + halb, c[2] + (wurf() - .5) * 2 * l))]; aus.push({ art: 'stab', a: c, b: d, r: .012 + .03 * wurf() ** 2, rolle: 0, ruht: [fest(c), fest(d)], schwimmt: false }); }
    y += r * 1.55;
  }
  // Gewürfelt wird auch das freie Feld, damit die anderen bleiben, wie sie sind.
  const holz = ohneFeld === undefined ? aus : aus.filter((h, i) => i < vorher || Math.abs(h.a[2] - ohneFeld) > W!.weite / 2);
  if (!ziel || !W) return holz;
  // D1788: Dreizehn gleich dicke Stämme übereinander lasen sich als Stroh. Im Bild liegen an ihrer Stelle die Stämme aus `KREUZ`, dahinter dichtet der dunkle Pfropf; die Sperren rechnet die Szene weiter aus dem vollen Stapel.
  holz.length = vorher;
  const wz = mulberry(178_630), halb = W.weite / 2 - .06, mitte = [...W.felder].sort((a, b) => a - b)[Math.floor(W.felder.length / 2)];
  // Das Nordfeld liegt gespiegelt, damit nicht zweimal derselbe Stapel steht.
  for (const m of W.felder) if (m !== mitte && m !== ohneFeld) for (const s of KREUZ) if (s.nur !== (m > mitte ? 'nord' : 'sued')) {
    const um = m > mitte ? 1 : -1, r = s.r * (.95 + .1 * wz()), /* Schräg geschnitten stünde die Stirn sonst in der Pfeilerwange. */ luft = halb - r * Math.min(1, Math.abs(s.a[1] - s.b[1]) / 5), ende = (e: Punkt3): Punkt3 => { const z = m + Math.max(-1, Math.min(1, e[0] * um + (Math.abs(e[0]) < 1 ? (wz() - .5) * .08 : 0))) * luft, x = ax + e[2] + (wz() - .5) * .05; return [x, Math.max(boden(x, z) + r * .7, S - e[1] + (wz() - .5) * .14), z]; };
    const a = ende(s.a), b = ende(s.b), fest = (p: Punkt3) => Math.max(0, p[1] - boden(p[0], p[2])) + .01, ruht: [number, number] = [fest(a), fest(b)];
    holz.push({ art: wz() < .6 ? 'bruch' : 'moder', a, b, r, rolle: wz() * 6.28, ruht, schwimmt: false });
    if (s.wurzel) { const k = r * 3.1 / HOLZMASS.wurzel.r, t = k * .35 / Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); holz.push({ art: 'wurzel', a: auf(a, b, -t), b: auf(a, b, t), r: k * HOLZMASS.wurzel.r, rolle: wz() * 6.28, ruht: [ruht[0], ruht[0]], schwimmt: false }); }
    // Zweige und Halme hängen talwärts an den Stämmen.
    for (let i = 0; i < 9; i++) { const c = auf(a, b, .06 + .88 * wz()), l = .4 + 1 * wz(), d: Punkt3 = [c[0] + .1 + .35 * wz(), c[1] - l * (.2 + .7 * wz()), Math.max(m - halb, Math.min(m + halb, c[2] + (wz() - .5) * l))]; holz.push({ art: 'stab', a: c, b: d, r: .01 + .02 * wz() ** 2, rolle: 0, ruht: [fest(c), fest(d)], schwimmt: false }); }
  }
  // D1788: Was in den äusseren Feldern klemmt, reisst mit ihnen. Eigener Würfel, damit kein Stamm anders liegt.
  const bruch = mulberry(178_820); let teil: Holzbruch | undefined;
  for (let i = vorher; i < holz.length; i++) {
    const h = holz[i]!, x = (h.a[0] + h.b[0]) / 2, z = (h.a[2] + h.b[2]) / 2;
    if (h.art === 'bruch' || h.art === 'moder' || !teil) teil = { feld: W.felder.reduce((n, m, k) => (Math.abs(m - z) < Math.abs(W.felder[n]! - z) ? k : n), 0), mitte: [x, (h.a[1] + h.b[1]) / 2, z], los: bruch(), quer: bruch() };
    h.bricht = teil;
  }
  // D1788: Zaunpfosten am Südufer. Sie stehen im Boden und bleiben stehen, wenn das Wasser fällt.
  for (const [x, z, hoch, ost, sued] of W.ziel?.umgebung.pfosten.stehend ?? []) {
    const g = boden(x, z), a: Punkt3 = [x - ost * .5, g - .5, z - sued * .5], b: Punkt3 = [x + ost * hoch, g + hoch, z + sued * hoch];
    holz.push({ art: 'moder', a, b, r: .085 + .03 * bruch(), rolle: bruch() * 6.28, ruht: [a[1] - boden(a[0], a[2]), b[1] - boden(b[0], b[2])], schwimmt: false });
  }
  holz.push(...gatter(feld), ...dachlatten(feld));
  return holz;
}

/** D1788: Seeseitige Fläche des gehobenen Blechs als `ab` in Metern (samt Riegel), Haufen von `vorn` bis dorthin, höchstens `oben` über und `tauch` unter dem Spiegel. */
export const HAUFEN = { blech: -.45, vorn: -2.3, oben: 1.3, tauch: -1, staemme: 11, zweige: 60 } as const;
/** Kürzester Abstand zweier Strecken. */
export function streckenabstand(a: Punkt3, b: Punkt3, c: Punkt3, d: Punkt3): number {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], w = [a[0] - c[0], a[1] - c[1], a[2] - c[2]];
  const pro = (p: number[], q: number[]) => p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!, k = (t: number) => Math.max(0, Math.min(1, t));
  const uu = pro(u, u), vv = pro(v, v), uv = pro(u, v), uw = pro(u, w), vw = pro(v, w), n = uu * vv - uv * uv;
  let s = n > 1e-9 ? k((uv * vw - vv * uw) / n) : 0; const t = k(vv > 1e-9 ? (uv * s + vw) / vv : 0); s = k(uu > 1e-9 ? (uv * t - uw) / uu : 0);
  return Math.hypot(w[0]! + s * u[0]! - t * v[0]!, w[1]! + s * u[1]! - t * v[1]!, w[2]! + s * u[2]! - t * v[2]!);
}
/**
 * D1788: Verkeilter Haufen auf der Seeseite der beiden äusseren Felder, bis ans gehobene Blech (`ort-wehr.jpg`). Holz schwimmt: Der Strom drückt es gegen
 * Blech und Pfeiler. Jeder Stamm sinkt von oben ein, bis er auf einem anderen liegt oder so tief taucht, wie der Auftrieb ihn lässt, und muss anliegen.
 * Eigener Würfel, nicht Teil von `treibholz()`: Die Strahlen (`wehrziel.ts`) und die Trefferkörper sehen ihn nicht. Bricht das Feld, geht er mit.
 */
export function wehrhaufen(feld: HoehenFeld, holz: readonly Treibstamm[]): Treibstamm[] {
  const becken = feld.staubecken, W = becken?.plan.wehr, Z = W?.ziel; if (!becken || !W || !Z) return [];
  const S = becken.spiegel, [X] = becken.plan.damm.linie[0]!, halb = W.weite / 2, wurf = mulberry(178_840), aus: Treibstamm[] = [];
  const mitte = [...W.felder].sort((a, b) => a - b)[Math.floor(W.felder.length / 2)]!;
  const fest = (p: Punkt3) => Math.max(0, p[1] - hoeheAufFlaeche(feld, p[0], p[2])) + .01, auf = (a: Punkt3, b: Punkt3, t: number): Punkt3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const dick = (h: Treibstamm) => (h.art === 'wurzel' ? h.r * .6 : h.r);
  for (const m of W.felder) if (m !== mitte) {
    const nahe = holz.filter(h => (h.art === 'bruch' || h.art === 'moder') && Math.min(h.a[2], h.b[2]) < m + halb && Math.max(h.a[2], h.b[2]) > m - halb && Math.max(h.a[0], h.b[0]) > X + HAUFEN.vorn - 1);
    const staemme: Treibstamm[] = [];
    for (let versuch = 0; versuch < 4000 && staemme.length < HAUFEN.staemme; versuch++) {
      const r = .065 + .108 * wurf() ** 1.2, lang = 1.5 + 2.5 * wurf() ** 1.4, kipp = (21 + 33 * wurf()) * Math.PI / 180, dreh = (wurf() - .5) * 2.2, hin = wurf() < .5 ? 1 : -1;
      const flach = lang * Math.cos(kipp), ds = Math.cos(dreh) * flach * hin, dab = Math.sin(dreh) * flach, hoch = lang * Math.sin(kipp) * (wurf() < .5 ? 1 : -1);
      // Die Führungsschienen stehen 10 cm vor der Wange.
      const quer = halb - .1 - r - .005, vor = HAUFEN.vorn + r, hinten = HAUFEN.blech - r - .005;
      if (Math.abs(ds) > 2 * quer || Math.abs(dab) > hinten - vor) continue;
      const anlage = wurf();
      let sm = (wurf() * 2 - 1) * (quer - Math.abs(ds) / 2), am = vor + Math.abs(dab) / 2 + wurf() * (hinten - vor - Math.abs(dab));
      if (anlage < .34) sm = (wurf() < .5 ? -1 : 1) * (quer - Math.abs(ds) / 2); else if (anlage < .7) am = hinten - Math.abs(dab) / 2;
      const lage = (h: number): [Punkt3, Punkt3] => [[X + am - dab / 2, S + h - hoch / 2, m + sm - ds / 2], [X + am + dab / 2, S + h + hoch / 2, m + sm + ds / 2]];
      const alle = [...nahe, ...staemme], abstand = (a: Punkt3, b: Punkt3) => alle.reduce((d, o) => Math.min(d, streckenabstand(a, b, o.a, o.b) - r - dick(o)), Infinity);
      let h = HAUFEN.oben - r - Math.abs(hoch) / 2;
      if (abstand(...lage(h)) < -.02) continue;
      while (h - Math.abs(hoch) / 2 > HAUFEN.tauch && abstand(...lage(h - .01)) >= -.02) h -= .01;
      const [a, b] = lage(h), oben = h + Math.abs(hoch) / 2 + r;
      if (oben < (staemme.length < 7 ? .75 : .3)) continue;
      const wange = [a, b].some(p => quer - Math.abs(p[2] - m) < .04), blech = [a, b].some(p => hinten - (p[0] - X) < .04 && p[1] - S > Z.tafel.unten - r);
      if (!wange && !blech && abstand(a, b) > .01) continue;
      const bricht = { feld: W.felder.indexOf(m), mitte: auf(a, b, .5), los: wurf(), quer: wurf() };
      staemme.push({ art: wurf() < .6 ? 'bruch' : 'moder', a, b, r, rolle: wurf() * 6.28, ruht: [fest(a), fest(b)], schwimmt: false, bricht });
    }
    aus.push(...staemme);
    // Ein Wurzelteller am dicksten Stamm, dessen Ende frei genug liegt.
    for (const h of [...staemme].sort((p, q) => q.r - p.r)) {
      const k = h.r * 3.1, frei = (p: Punkt3) => halb - .1 - Math.abs(p[2] - m) > k && HAUFEN.blech - (p[0] - X) > k * .6 && p[1] - S < HAUFEN.oben - k * .5 && staemme.every(o => o === h || streckenabstand(p, p, o.a, o.b) > o.r + k * .6);
      const ende = frei(h.a) ? [h.a, h.b] as const : frei(h.b) ? [h.b, h.a] as const : undefined; if (!ende) continue;
      const [e, f] = ende, t = k / HOLZMASS.wurzel.r * .35 / Math.hypot(f[0] - e[0], f[1] - e[1], f[2] - e[2]);
      aus.push({ art: 'wurzel', a: auf(e, f, -t), b: auf(e, f, t), r: k, rolle: wurf() * 6.28, ruht: [fest(e), fest(e)], schwimmt: false, bricht: h.bricht! });
      break;
    }
    // Feines Astwerk hängt stromauf an den Stämmen.
    for (let i = 0; i < HAUFEN.zweige && staemme.length; i++) {
      const h = staemme[Math.floor(wurf() * staemme.length)]!, c = auf(h.a, h.b, .05 + .9 * wurf()), l = .35 + .8 * wurf();
      const a: Punkt3 = [Math.min(X + HAUFEN.blech - .03, c[0]), c[1], c[2]];
      const b: Punkt3 = [Math.min(X + HAUFEN.blech - .03, c[0] - l * (wurf() - .2)), Math.max(S - .3, Math.min(S + HAUFEN.oben, c[1] + l * (wurf() - .4))), Math.max(m - halb + .13, Math.min(m + halb - .13, c[2] + l * (wurf() * 2 - 1)))];
      aus.push({ art: 'stab', a, b, r: .007 + .022 * wurf() ** 2, rolle: wurf() * 6.28, ruht: [fest(a), fest(b)], schwimmt: false, bricht: h.bricht! });
    }
  }
  return aus;
}

/** D1817: Was die Flut in die Weide am Ufer getrieben hat. Vor dem Stamm liegt stromauf ein Geniste und bleibt dort hängen, wenn das Wasser fällt;
 * zwischen den Ruten stecken kleine Bündel aus Zweigen, die mit dem Spiegel sinken. Die Kronenmitte ist die der alten Lage in Weltmetern. */
export function weidentreibgut(feld: HoehenFeld, holz: readonly Treibstamm[] = []): Treibstamm[] {
  const becken = feld.staubecken; if (!becken?.plan.verhau || !WEIDENPLATZ) return [];
  const S = becken.spiegel, wurf = mulberry(181_700), aus: Treibstamm[] = [], [mx, mz] = anWeidenplatz(1069.35, 858.8), [fx, fz] = WEIDENPLATZ.nach;
  // Liegt stromauf ein Stamm an der Weide, fängt sich das Geniste vor ihm und sinkt mit ihm.
  const { mitte: [sx, sz], r: sr } = WEIDENPLATZ.stamm, davor = holz.find(h => (h.art === 'bruch' || h.art === 'moder') && h.schwimmt && !h.weg && zurStrecke(sx, sz, h.a[0], h.a[2], h.b[0], h.b[2]) < h.r + sr + .1);
  /** Um so viel rückt ein Zweig nach Westen, damit er vor dem Stamm liegt; `immer`: auch wenn er ihn gar nicht berührt. */
  const vorDenStamm = (a: Punkt3, b: Punkt3, immer: boolean): number => {
    if (!davor) return 0;
    const { a: p, b: q, r } = davor, lx = q[0] - p[0], lz = q[2] - p[2], luft = r + .02;
    if (!immer && ![0, .25, .5, .75, 1].some(t => zurStrecke(a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t, p[0], p[2], q[0], q[2]) < luft)) return 0;
    return Math.max(0, ...[a, b].map(e => e[0] - (p[0] + lx * (e[2] - p[2]) / lz - luft * Math.hypot(lx, lz) / Math.abs(lz))));
  };
  const buendel = (x: number, z: number, zahl: number, weit: number, hoch: number, haelt: boolean) => {
    // Im Bündel liegen die Zweige grob gleich, weil sie der Strom ausrichtet.
    const richtung = wurf() * Math.PI;
    for (let i = 0; i < zahl; i++) {
      const w = richtung + (wurf() - .5) * 1.5, l = .25 + .75 * wurf() ** 1.5, px = x + (wurf() - .5) * weit, pz = z + (wurf() - .5) * weit, y = S + .01 + hoch * wurf() ** 2, dx = Math.cos(w) * l / 2, dz = Math.sin(w) * l / 2, nick = (wurf() - .4) * .3 * l;
      const a: Punkt3 = [px - dx, Math.max(S - .02, y - nick), pz - dz], b: Punkt3 = [px + dx, Math.max(S - .02, y + nick), pz + dz], west = vorDenStamm(a, b, haelt);
      a[0] -= west; b[0] -= west;
      const ruht = (q: Punkt3) => haelt && !davor ? Math.max(.03, q[1] - hoeheAufFlaeche(feld, q[0], q[2])) : .03;
      aus.push({ art: 'stab', a, b, r: .006 + .012 * wurf() ** 2, rolle: wurf() * 6.28, ruht: [ruht(a), ruht(b)], schwimmt: false });
    }
  };
  // Das Wasser zieht nach Osten zum Wehr: Vor dem Stamm heißt westlich davon.
  for (let k = 0; k < 5; k++) { const w = Math.PI + (wurf() - .5) * 1.9; buendel(fx + Math.cos(w) * .85, fz + Math.sin(w) * .85, 12, .5, .22, true); }
  for (let k = 0; k < 16; k++) { const w = wurf() * 6.28, r = 2.2 + 2.2 * wurf(); buendel(mx + Math.cos(w) * r, mz + Math.sin(w) * r, 7, .42, .1, false); }
  return aus;
}

/** Höhe eines Endes, wenn das Wasser hier um `gefallen` Meter tiefer steht. */
export const endhoehe = (y: number, gefallen: number, grund: number, ruht: number): number => (gefallen > 0 ? Math.max(y - gefallen, Math.min(y, grund + ruht)) : y);

/** Feste Sperren. Treibende Stämme behandelt die Physikprobe in holzkontakt. */
export function treibholzSperren(feld: HoehenFeld, holz: readonly Treibstamm[]): [x: number, z: number, r: number][] {
  const S = feld.staubecken?.spiegel ?? 0, aus: [number, number, number][] = [], belegt = new Set<string>();
  for (const h of holz) {
    if (h.weg || h.art === 'stab' || h.art === 'ast') continue;
    const l = Math.hypot(h.b[0] - h.a[0], h.b[2] - h.a[2]), n = Math.max(1, Math.ceil(l / .45));
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = h.a[0] + (h.b[0] - h.a[0]) * t, y = h.a[1] + (h.b[1] - h.a[1]) * t, z = h.a[2] + (h.b[2] - h.a[2]) * t, k = `${Math.round(x / .35)}:${Math.round(z / .35)}`;
      // Über Kopf hindert ein Stamm niemanden: gerechnet von dem, worauf die Figur steht oder schwimmt.
      if (belegt.has(k) || y - h.r > Math.max(hoeheAufFlaeche(feld, x, z), S - 1.2) + 1.8) continue;
      belegt.add(k); aus.push([x, z, h.art === 'wurzel' ? h.r * .7 : Math.max(.24, h.r)]);
    }
  }
  return aus;
}
