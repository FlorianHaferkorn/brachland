/** D1600. Schutzwege in Weltmetern. Tiere nutzen die gesetzten Bäume, Bewohner ihre eingetragenen Fußwege. */
import { aufStrecke, fussweg, wegZwischen, type Aufenthalt, type Punkt, type Strecke } from '../bewohner/tageslauf.js';
import type { Bewohner } from '../data/schema.js';
import { kursNach, rest, tiertrittFrei, TIERGANG, type Umfeld } from '../world/tierkurs.js';

interface Baum { art: string; position: readonly number[]; skalierung: number }
interface Ort { x: number; z: number }
interface Tier extends Ort { x0: number; z0: number; kurs: number; gang: number; deckung?: Ort | null; schutzTempo?: number }

/** Rasterweite = Radius des gewohnten Rundgangs. Beim Suchen nur die neun benachbarten Felder lesen. */
export class Baumdeckung {
  private readonly felder = new Map<string, Baum[]>();
  constructor(baeume: readonly Baum[], private readonly radius: number, private readonly abstandM: number) {
    for (const b of baeume) {
      if (b.art !== 'laubbaum' && b.art !== 'nadelbaum') continue;
      const [x,,z] = b.position, feld = Math.floor(x / radius) + '/' + Math.floor(z / radius);
      const liste = this.felder.get(feld);
      if (liste) liste.push(b); else this.felder.set(feld, [b]);
    }
  }

  private suche(l: Tier, u: Umfeld): Ort | null {
    const r = this.radius, ix = Math.floor(l.x0 / r), iz = Math.floor(l.z0 / r);
    let ziel: Ort | null = null, beste = Infinity;
    for (let i = ix - 1; i <= ix + 1; i++) for (let j = iz - 1; j <= iz + 1; j++) {
      for (const b of this.felder.get(i + '/' + j) ?? []) {
        const [x,,z] = b.position;
        if (Math.hypot(x - l.x0, z - l.z0) > r) continue;
        // Auf der nahen Seite unter der Krone bleiben, nicht bis in die Stammkollision gehen.
        const dx = x - l.x, dz = z - l.z, d = Math.hypot(dx, dz);
        const weg = Math.max(0, d - this.abstandM * Math.max(1, b.skalierung));
        if (weg >= beste) continue;
        if (!weg) return { x: l.x, z: l.z };
        // Gerader Zugang in Dezimeterschritten wie die Bogenprüfung (D1057).
        const n = Math.ceil(weg / .1);
        let y = u.hoeheAn(l.x, l.z);
        for (let k = 1; k <= n; k++) {
          const t = weg / d * k / n, px = l.x + t * dx, pz = l.z + t * dz, py = u.hoeheAn(px, pz);
          if (!tiertrittFrei(u, px, pz, false, py - y, weg / n, 1)) break;
          y = py;
          if (k === n) { ziel = { x: px, z: pz }; beste = weg; }
        }
      }
    }
    return ziel;
  }

  /** Ohne begehbaren Zugang bleibt der gewöhnliche Gang zuständig. Beim nächsten Aufbruch erneut suchen. */
  schritt(l: Tier, art: string, tempo: number, dt: number, u: Umfeld, aufbruch: boolean) {
    if (TIERGANG.imWasser.includes(art)) return;
    if (l.deckung === undefined || (aufbruch && !l.deckung)) l.deckung = this.suche(l, u);
    if (!l.deckung) return;
    const dx = l.x - l.deckung.x, dz = l.z - l.deckung.z, d = Math.hypot(dx, dz);
    if (d < 1e-4) { l.schutzTempo = 0; return 'steht'; }
    const ziel = Math.atan2(dx, dz);
    l.kurs = kursNach(art, 'ruhig', l.kurs, ziel, dt, l.gang);
    if (Math.abs(rest(l.kurs, ziel)) >= .05) { l.schutzTempo = 0; return 'wendet'; }
    // Setzung: Aus dem Äseschritt innerhalb der üblichen Vorausschau anhalten.
    // Antritt und Bremsung mit gleicher Kraft je kg, v² = 2 a s.
    const a = tempo ** 2 / (2 * TIERGANG.bogen.voraus), vor = l.schutzTempo ?? 0;
    const v = Math.min(tempo, vor + a * dt, Math.sqrt(2 * a * d));
    const weit = Math.min(d, (vor + v) * dt / 2), x = l.x - Math.sin(l.kurs) * weit, z = l.z - Math.cos(l.kurs) * weit;
    if (!tiertrittFrei(u, x, z, false, u.hoeheAn(x, z) - u.hoeheAn(l.x, l.z), weit, 1)) {
      l.deckung = null;
      l.schutzTempo = 0;
      return;
    }
    l.x = x; l.z = z; l.schutzTempo = v;
    return 'geht';
  }
}

/** Erst den laufenden Fußweg abschließen. Beim Wetterwechsel auch auf dem Rückweg
 * die nächste Station erreichen, dann dem inzwischen weitergelaufenen Plan folgen.
 * Kein Überspringen von Knicken und kein Versetzen zum Haus beim ersten Tropfen. */
export class Regenweg {
  private ort?: string;
  private gang?: { strecke: Strecke; ab: number; tempo: number; nach: string; last: Aufenthalt['last'] };
  constructor(private readonly b: Bewohner, private readonly meter: (ll: Punkt) => Punkt, private readonly dach: string) {}

  jetzt(plan: Aufenthalt, sekunde: number, regen: boolean): Aufenthalt {
    const g = this.gang;
    if (g) {
      const weit = Math.max(0, (sekunde - g.ab) * g.tempo);
      if (weit < g.strecke.meter.at(-1)!) {
        return { ...aufStrecke(g.strecke, weit), platz: g.nach, tempo: g.tempo, last: g.last, tut: 'gehen' };
      }
      this.ort = g.nach;
      this.gang = undefined;
    }
    if (!this.ort) {
      if (!regen || plan.tut === 'gehen' || plan.tut === 'drinnen') return plan;
      this.ort = plan.platz;
    }
    if ((!regen || plan.tut === 'drinnen') && this.ort === plan.platz && plan.tut !== 'gehen') {
      this.ort = undefined;
      return plan;
    }
    const nach = regen ? this.dach : plan.platz;
    const last = g?.last ?? (this.ort === this.dach ? 'keine' : plan.last);
    if (nach !== this.ort) {
      const strecke = fussweg(wegZwischen(this.b, this.ort, nach, this.meter));
      const tempo = last === 'voll' ? this.b.tempo.beladen : this.b.tempo.leer;
      this.gang = { strecke, tempo, ab: sekunde, nach, last };
    }
    const p = this.b.plaetze[this.ort], [x, z] = this.meter(p.ort);
    return { x, z, platz: this.ort, tut: 'stehen', last, drehung: p.blick * Math.PI / 180, tempo: 0 };
  }
}
