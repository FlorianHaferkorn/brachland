/** D1506–D1510. Die Kamera ist ein virtueller Blickpunkt ohne Masse. Alle Wege in m, Zeit in s.
 * Das Nachführen ist eine Bildregel, kein Eingriff in die Kräfte auf Figur, Gegner oder Pflanzen. */
import K from '../../content/kamerafrei.json';
import {
  blickMitFuessen, FUSSRAND, kuerzungSchritt, neueSchulterlage, PROBE_ABSTAND, SCHULTERWAHL,
  schulterSchritt, schulterZug, sichtFrei, ZIEL_RAND,
} from '../kampf/sichtlinie.js';
import type { Kollisionsfeld } from './kollision.js';
import { WILDWUCHS_AN } from '../world/wildwuchs.js';

// D1724: Für das Dickicht brauchen wir auch unterhalb der Mindestlänge die Kugelprobe
// und den Laubschnitt D1509. Feste Messkameras bleiben in RegionsSzene ausgenommen.
export const KAMERAFREI_AN = WILDWUCHS_AN ||
  (typeof location !== 'undefined' && new URLSearchParams(location.search).get('kamerafrei') === '1');
export const KAMERAFREI = K;

type Ort = { x: number; y: number; z: number };
type Dach = { trifft(x: number, y: number, z: number, r: number): boolean };
const ort = () => ({ x: 0, y: 0, z: 0 });
function setze(p: Ort, x: number, y: number, z: number) {
  p.x = x; p.y = y; p.z = z;
}
function zwischen(p: Ort, a: Ort, b: Ort, t: number) {
  setze(p, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
}
function abstand(a: Ort, b: Ort) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

// Der Querschnitt zwischen zwei Proben muss noch die ganze Kugel überdecken (Pythagoras).
const HUELLE = Math.hypot(K.radius, PROBE_ABSTAND / 2);
const SEITEN = [0, K.schwenk, -K.schwenk, Math.PI / 2, -Math.PI / 2];
const BODENLUFT = 0.45; // wie kameraVersperrt (D789)

/** Größte Entfernung der Nahebene, bei der beide Diagonalen in die Kugel passen. */
export function nahgrenze(winkelGrad: number, format: number): number {
  return K.radius / Math.sqrt(1 + (1 + format ** 2) * Math.tan(winkelGrad * Math.PI / 360) ** 2);
}

export class Kamerafahrt {
  readonly lage = ort();
  readonly blick = ort();
  bildwinkel = 0;
  private readonly probe = ort();
  private readonly wahl = ort();
  private readonly schrittziel = ort();
  private readonly start = ort();
  private readonly ende = ort();
  private readonly a: [number, number, number] = [0, 0, 0];
  private readonly b: [number, number, number] = [0, 0, 0];
  private readonly schulter = neueSchulterlage();
  private anteil = 1;
  private sx = 0;
  private sz = 0;
  private ziel = false;
  private gesetzt = false;
  private ausweg = 0;
  private freiSeit = 0;
  private kuerzung = 0;
  private einziehen = false;
  private warten = 0;

  constructor(
    private readonly feld: Pick<Kollisionsfeld, 'trifftKugel'>,
    readonly boden: (x: number, z: number) => number,
    private readonly dach?: Dach,
  ) {}

  trifft(x: number, y: number, z: number, r = K.radius): boolean {
    const h = this.boden(x, z);
    return y < h + Math.max(r, BODENLUFT) || this.feld.trifftKugel(x, y, z, r, h)
      || !!this.dach?.trifft(x, y, z, r);
  }

  /** Freier Anteil der Strecke, einschließlich Endpunkt. D781 mit überlappenden Kugeln.
   * Feste Schrittweite verhindert eine wechselnde Probenlage am Türpfosten. */
  private reichweite(a: Ort, b: Ort): number {
    const d = abstand(a, b);
    if (d < 1e-8) return 1;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    let gut = 0;
    for (let i = 1; ; i++) {
      let bis = Math.min(1, i * PROBE_ABSTAND / d);
      if (this.trifft(a.x + dx * bis, a.y + dy * bis, a.z + dz * bis, HUELLE)) {
        // Sechs Halbierungen wie D781, Rest < 5 mm.
        for (let j = 0; j < 6; j++) {
          const t = (gut + bis) / 2;
          if (this.trifft(a.x + dx * t, a.y + dy * t, a.z + dz * t, HUELLE)) bis = t;
          else gut = t;
        }
        return gut;
      }
      if (bis === 1) return 1;
      gut = bis;
    }
  }

  private readonly verdeckt = (x: number, y: number, z: number) => this.trifft(x, y, z, PROBE_ABSTAND / 2);

  private sieht(p: Ort): boolean {
    if (!this.ziel) return true;
    this.a[0] = p.x; this.a[1] = p.y; this.a[2] = p.z;
    return sichtFrei(this.a, this.b, this.verdeckt, ZIEL_RAND);
  }

  private readonly schulterFrei = (anteil: number) => {
    const e = this.ende, q = this.probe;
    setze(q, e.x + this.sx * anteil, e.y, e.z + this.sz * anteil);
    const t = this.reichweite(this.start, q);
    if (t < SCHULTERWAHL.arm || (1 - t) * abstand(this.start, q) > K.vorsprung) return false;
    zwischen(q, this.start, q, t);
    return this.sieht(q);
  };

  /** 0 = Wunsch, 1 = unter der Traufe, dann Schwenk nach rechts und links.
   * Die beiden Querlagen sind der Ausweg direkt vor einer hohen Wand. */
  private versuch(nr: number): number {
    const a = this.start, b = this.ende, q = this.probe;
    const dx = b.x - a.x, dz = b.z - a.z;
    const winkel = SEITEN[Math.max(0, nr - 1)], c = Math.cos(winkel), s = Math.sin(winkel);
    setze(q, a.x + c * dx + s * dz, nr === 1 ? a.y : b.y, a.z + c * dz - s * dx);
    const t = this.reichweite(a, q);
    zwischen(q, a, q, t);
    return abstand(a, q);
  }

  /** Den Ausweg halten, bis die Wunschlage stabil frei oder ein anderer Weg deutlich besser ist. */
  private waehle(dt: number, minimum: number) {
    const voll = abstand(this.start, this.ende);
    let weit = this.versuch(0), klar = this.sieht(this.probe);
    const frei = weit >= voll - 1e-6 && klar;
    this.freiSeit = frei ? this.freiSeit + dt : 0;
    if (frei && this.freiSeit >= K.haltezeit) this.ausweg = 0;
    let beste = 0;
    Object.assign(this.wahl, this.probe);
    if (frei && !this.ausweg) return;
    // Im Dickicht zuerst auf der Blickachse einziehen. Erst wenn die Kamera
    // die Figur berühren könnte oder das Ziel verdeckt ist, seitlich ausweichen.
    if (WILDWUCHS_AN && !this.ausweg && klar && weit >= minimum) return;
    if (this.ausweg) {
      const w = this.versuch(this.ausweg), gut = this.sieht(this.probe);
      if ((gut || !klar) && w + K.vorsprung >= weit) {
        weit = w; klar = gut; beste = this.ausweg;
        Object.assign(this.wahl, this.probe);
      }
    }
    if (!frei && (!klar || weit < voll - K.vorsprung)) for (let i = 1; i <= SEITEN.length; i++) {
      if (i === beste || (i === 1 && this.ende.y <= this.start.y)) continue;
      if (i >= 4 && weit >= minimum) break;
      const w = this.versuch(i);
      if (w < Math.min(weit, minimum)) continue;
      const gut = this.sieht(this.probe);
      if (gut !== klar ? !gut : w <= weit + K.vorsprung) continue;
      weit = w; klar = gut; beste = i;
      Object.assign(this.wahl, this.probe);
      if (klar && weit >= voll - K.vorsprung) break;
    }
    this.ausweg = beste;
    // D192: Wenn die Figur den Gegner sieht, der gewählte Arm aber nicht, näher versuchen.
    if (!klar && weit > minimum && this.sieht(this.start)) {
      for (let i = 1; i <= 8; i++) {
        zwischen(this.probe, this.start, this.wahl, 1 - (1 - minimum / weit) * i / 8);
        if (this.sieht(this.probe)) { Object.assign(this.wahl, this.probe); break; }
      }
    }
  }

  /** Ein Schritt. Die Schulter wird vor der Raumprüfung versetzt, nie nachträglich.
   * Alle Puffer gehören der Fahrt, auch der Rückgabewert bleibt derselbe. */
  schritt(brust: Ort, wunsch: Ort, dt: number, minimum: number, fokus: Ort | null = null, sx = 0, sz = 0): Ort {
    const p = this.lage, a = this.start, b = this.ende, q = this.schrittziel;
    // Nur ein echter Ortswechsel setzt die Fahrt neu. Ein schneller Zoom kürzt den
    // Wunscharm, darf aber die Begrenzung des Wegs zwischen zwei Bildern nicht umgehen.
    if (this.gesetzt && abstand(a, brust) > abstand(a, b) + K.tempo * dt) {
      this.gesetzt = false; this.ausweg = 0; this.warten = 0;
    }
    // Beim Gehen um die für einen vollen Einzug nötige Zeit vorausschauen.
    // Blickrichtung und Höhe über Grund halten, auch auf einem ansteigenden Weg.
    let vorgriff = 0;
    if (WILDWUCHS_AN && this.gesetzt && dt > 0 && !this.ausweg) {
      const dx = brust.x - a.x, dz = brust.z - a.z;
      if (dx || dz) {
        const d = abstand(brust, wunsch), t = d / (K.tempo * dt);
        const x = brust.x + t * dx, z = brust.z + t * dz;
        const dy = this.boden(x, z) - this.boden(brust.x, brust.z);
        setze(this.probe, x, brust.y + dy, z);
        setze(q, wunsch.x + t * dx, wunsch.y + dy, wunsch.z + t * dz);
        vorgriff = (1 - this.reichweite(this.probe, q)) * d;
      }
    }
    setze(a, brust.x, brust.y, brust.z); setze(b, wunsch.x, wunsch.y, wunsch.z);
    this.ziel = !!fokus;
    if (fokus) {
      this.b[0] = fokus.x; this.b[1] = fokus.y; this.b[2] = fokus.z;
      this.sx = sx; this.sz = sz;
      schulterSchritt(this.schulter, this.schulterFrei, dt);
    } else this.schulter.anteil = 1;
    this.anteil = schulterZug(this.anteil, this.schulter.anteil, dt);
    b.x += sx * this.anteil; b.z += sz * this.anteil;
    const voll = abstand(a, b);
    this.waehle(dt, minimum);
    // Einfahren schnell, Ausfahren langsam. Die Kugel darf nie zum Einhalten des Mindestarms
    // über die Wand hinaus. Auch der Zwischenweg vom letzten Bild wird geprüft.
    const frei = abstand(a, this.wahl), soll = Math.max(vorgriff, voll - frei);
    if (vorgriff > 0) this.warten = voll / K.tempo + K.haltezeit;
    else if (soll >= this.kuerzung && soll > 0) this.warten = K.haltezeit;
    else this.warten = Math.max(0, this.warten - dt);
    if (!this.gesetzt) this.kuerzung = soll;
    else if (soll >= this.kuerzung || !this.warten)
      this.kuerzung = kuerzungSchritt(this.kuerzung, soll, dt, K.rueckkehr, 0, K.einzug);
    const arm = Math.min(frei, Math.max(minimum, voll - this.kuerzung));
    zwischen(q, a, this.wahl, frei > 0 ? arm / frei : 0);
    // Beim Sprung unter einen Balken kann selbst der Brustpunkt überlappen.
    // Dann die letzte freie Lage behalten. Beim Einsetzen fehlt sie noch.
    const neu = !this.gesetzt || this.trifft(p.x, p.y, p.z);
    if ((neu || frei < HUELLE) && this.trifft(q.x, q.y, q.z)) {
      if (!neu) return p;
      this.ausweichstart(q, a, Math.max(minimum, voll));
    }
    if (neu) {
      this.kuerzung = soll;
      Object.assign(p, q);
      this.gesetzt = true;
      this.einziehen = false;
    } else {
      const weg = K.tempo * dt;
      if (this.einziehen) this.einziehen = this.reichweite(p, q) < 1;
      const strecke = abstand(p, q), schritt = strecke > weg ? weg / strecke : 1;
      zwischen(q, p, q, schritt);
      // Eine freie Sollposition und freie Fahrt dorthin garantieren beim
      // Queren eines Stamms noch keine Sicht vom Zwischenpunkt zur Figur.
      if (this.einziehen || this.reichweite(p, q) < 1 ||
          (WILDWUCHS_AN && schritt < 1 && this.reichweite(a, q) < 1)) {
        // Bis zur freien Verbindung zur Wunschlage am Hindernis entlang zurückziehen.
        // Auf einer Dachfläche waagerecht gleiten, an der Wand entlang einer freien Achse.
        this.einziehen = true;
        this.gleite(a, weg);
      } else Object.assign(p, q);
    }
    // Beim Erreichen des Anschlags genau diese Verkürzung halten, sonst springt der
    // Arm beim Freiwerden um den Rest der noch nicht abgeklungenen Dämpfung.
    if (soll > this.kuerzung && abstand(p, this.wahl) < 1e-6) this.kuerzung = soll;
    return p;
  }

  /** Nur beim Einsetzen in einem überlappenden Körper. Erst in Blickachse
   * zurück, dann unter dem Sturz und schließlich seitlich neben einem Stamm suchen. */
  private ausweichstart(q: Ort, a: Ort, laenge: number) {
    const winkel = Math.atan2(this.ende.x - a.x, this.ende.z - a.z);
    for (let i = 1; i <= Math.ceil(laenge / PROBE_ABSTAND); i++) {
      const d = i * PROBE_ABSTAND;
      for (let j = 0; j < 6; j++) {
        if (j === 1 || j === 2) setze(q, a.x, a.y + (j === 1 ? -d : d), a.z);
        else {
          const w = winkel + (j === 0 ? 0 : j - 2) * Math.PI / 2;
          setze(q, a.x + d * Math.sin(w), a.y, a.z + d * Math.cos(w));
        }
        if (!this.trifft(q.x, q.y, q.z, HUELLE)) return;
      }
    }
  }

  private gleite(a: Ort, weg: number) {
    const p = this.lage, q = this.probe;
    for (let i = 0; i < 5; i++) {
      setze(q, i === 3 || i === 4 ? p.x : a.x, i === 0 || i === 4 ? a.y : p.y, i === 2 || i === 4 ? p.z : a.z);
      const d = abstand(p, q);
      if (d < 1e-6) continue;
      zwischen(q, p, q, Math.min(1, weg / d));
      if (this.reichweite(p, q) === 1) { Object.assign(p, q); return; }
    }
  }

  /** Auch der Trefferstoß darf die Nahebene nicht durch die Wand schieben. */
  stossFrei(p: Ort): boolean {
    return this.reichweite(this.lage, p) === 1;
  }

  /** Beide Blickstrahlen im selben Bild, mit D944-Fußrand. Horizontal die Winkelhalbierende,
   * vertikal den bisherigen Zielanteil nur soweit nötig begrenzen. */
  rahmeKampf(brust: Ort, fuss: number, kopf: number, ziel: Ort & { fuss?: number; kopf?: number },
    winkelGrad: number, anteil: number, format: number): Ort {
    const p = this.lage;
    const ax = brust.x - p.x, az = brust.z - p.z, bx = ziel.x - p.x, bz = ziel.z - p.z;
    const da = Math.hypot(ax, az) || 1, db = Math.hypot(bx, bz) || 1;
    let x = ax / da + bx / db, z = az / da + bz / db;
    const l = Math.hypot(x, z);
    if (l < 1e-6) { x = ax / da; z = az / da; }
    else { x /= l; z /= l; }
    const ta = Math.max(0.1, x * ax + z * az), tb = Math.max(0.1, x * bx + z * bz);
    const rand = FUSSRAND * winkelGrad * Math.PI / 360;
    const tief = (ziel.fuss ?? ziel.y) - p.y, hoch = (ziel.kopf ?? ziel.y) - p.y;
    const unten = Math.min(Math.atan2(fuss - p.y, ta), Math.atan2(tief, tb));
    const oben = Math.max(Math.atan2(kopf - p.y, ta), Math.atan2(hoch, tb));
    const y = blickMitFuessen(p.y, brust.y + (ziel.y - brust.y) * anteil, ta + (tb - ta) * anteil, fuss, ta, winkelGrad);
    const neigung = Math.atan2(y - p.y, ta + (tb - ta) * anteil);
    const blick = oben - unten > 2 * rand ? (oben + unten) / 2 : Math.max(oben - rand, Math.min(unten + rand, neigung));
    // Horizontal zählt die Tiefe nach der Neigung. Je Körper das nähere Ende nehmen.
    const c = Math.cos(blick), s = Math.sin(blick);
    const tiefeA = ta * c + Math.min((fuss - p.y) * s, (kopf - p.y) * s);
    const tiefeB = tb * c + Math.min(tief * s, hoch * s);
    const quer = Math.max(Math.atan2(Math.abs(ax * z - az * x), format * tiefeA),
      Math.atan2(Math.abs(bx * z - bz * x), format * tiefeB));
    const halb = Math.max(quer, oben - blick, blick - unten);
    this.bildwinkel = Math.max(winkelGrad, Math.min(K.weitwinkel, halb * 360 / (Math.PI * FUSSRAND)));
    setze(this.blick, p.x + x, p.y + Math.tan(blick), p.z + z);
    return this.blick;
  }
}
