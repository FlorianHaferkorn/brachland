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

export type Punkt3 = [x: number, y: number, z: number];
/** `bruch` und `moder`: Stamm; `wurzel`: Wurzelteller am dicken Ende `a`; `ast`: Geäst; `stab`: dünner Zweig. */
export type Holzart = 'bruch' | 'moder' | 'wurzel' | 'ast' | 'stab';
export interface Treibstamm {
  art: Holzart; /** Dickes Ende. */ a: Punkt3; b: Punkt3; r: number; /** Drehung um die Längsachse. */ rolle: number;
  /** So hoch über dem Grund kommen die Enden zu liegen, wenn das Wasser weg ist. */ ruht: [number, number];
  /** Er liegt im Wasser und wiegt sich. */ schwimmt: boolean;
  /** Alle Teile desselben Baums teilen sich eine Fahrt. */
  weg?: { von: [number, number]; nach: [number, number]; dauer: number; versatz: number; fahrt?: Treibfahrt };
}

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

/** D1786: Schräge Stämme je Aussenfeld, wie auf der Rückseite des Zielbilds. Anteile: `s` quer von −1 (Nord) bis 1 (Süd), `h` Meter unter dem Spiegel, `ab` hinter der Achse. Das tiefe Ende
 * bleibt dicht am alten Verhau, weiter vor ragt nur, was über Kopf liegt: Die Trefferkörper ändern sich nicht. */
const SCHRAEG = [
  { a: [-1, -.55, 1.25], b: [1, .75, 1.75], r: .27 }, { a: [-.35, -.35, 1.7], b: [1, .2, 1.35], r: .22 }, { a: [-.62, .8, 1.95], b: [1, 1.95, 1.2], r: .3, wurzel: true },
  { a: [-1, 1.75, 1.35], b: [.9, 2.75, 1.1], r: .24 }, { a: [1, 1.15, 1.5], b: [-1, 2.9, 1.05], r: .19 }, { a: [-1, 3.0, 1.2], b: [.5, 3.75, 1.1], r: .21 },
] as const;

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
    let weg: Treibstamm['weg'];
    if (wandert) {
      // Der Weg herunter braucht auf ganzer Länge Wasser unter dem Stamm und führt nicht über das Tier.
      for (let k = 0; k < 30 && !weg; k++) {
        const f = 45 + 35 * zuf(), q = 2.6 + .5 * zuf(), vx = x + Math.cos(q) * f, vz = z + Math.sin(q) * f;
        let gut = true;
        for (let t = 0; t <= 1 && gut; t += .025) {
          const mx = x + (vx - x) * t, mz = z + (vz - z) * t;
          gut = tief(mx, mz, mindesttiefe, l / 2 + .4);
          if (PHYSIK_AKTIV && gut) gut = tief(mx-dx, mz-dz, mindesttiefe, r) && tief(mx+dx, mz+dz, mindesttiefe, r);
        }
        const tempo = PHYSIK_AKTIV ? treibtempo(x-vx,z-vz) : .19;
        if (gut && tempo > 0) weg = { von: [vx, vz], nach: [x, z], dauer: f / tempo, versatz: zuf() };
      }
      if (!weg) continue;
    }
    n++;
    // Ohne Physikprobe liegt das Wurzelende tiefer.
    baum([x - dx, S - r * .34, z - dz], [x + dx, S - r * .16, z + dz], r, zuf() < .42, true, weg);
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
  const wz = mulberry(178_630), halb = W.weite / 2 - .06, mitte = [...W.felder].sort((a, b) => a - b)[Math.floor(W.felder.length / 2)];
  // Das Nordfeld liegt gespiegelt, damit nicht zweimal derselbe Stapel steht.
  for (const m of W.felder) if (m !== mitte && m !== ohneFeld) for (const s of SCHRAEG) {
    const um = m > mitte ? 1 : -1, r = s.r * (.88 + .24 * wz()), ende = (e: readonly [number, number, number]): Punkt3 => { const z = m + Math.max(-1, Math.min(1, e[0] * um + (Math.abs(e[0]) < 1 ? (wz() - .5) * .2 : 0))) * halb, x = ax + e[2] + (wz() - .5) * .14; return [x, Math.max(boden(x, z) + r * .7, S - e[1] + (wz() - .5) * .3), z]; };
    const a = ende(s.a), b = ende(s.b), fest = (p: Punkt3) => Math.max(0, p[1] - boden(p[0], p[2])) + .01, ruht: [number, number] = [fest(a), fest(b)];
    holz.push({ art: wz() < .6 ? 'bruch' : 'moder', a, b, r, rolle: wz() * 6.28, ruht, schwimmt: false });
    if ('wurzel' in s) { const k = r * 3.1 / HOLZMASS.wurzel.r, t = k * .35 / Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); holz.push({ art: 'wurzel', a: auf(a, b, -t), b: auf(a, b, t), r: k * HOLZMASS.wurzel.r, rolle: wz() * 6.28, ruht: [ruht[0], ruht[0]], schwimmt: false }); }
    // Zweige und Halme hängen talwärts an den Stämmen.
    for (let i = 0; i < 9; i++) { const c = auf(a, b, .06 + .88 * wz()), l = .4 + 1 * wz(), d: Punkt3 = [c[0] + .1 + .35 * wz(), c[1] - l * (.2 + .7 * wz()), Math.max(m - halb, Math.min(m + halb, c[2] + (wz() - .5) * l))]; holz.push({ art: 'stab', a: c, b: d, r: .01 + .02 * wz() ** 2, rolle: 0, ruht: [fest(c), fest(d)], schwimmt: false }); }
  }
  return holz;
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
