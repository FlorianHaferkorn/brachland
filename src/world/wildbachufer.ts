/** D1636. Maß und Lage in m. Steine sind in der Sohle eingebettet.
 * Die verklemmten Hölzer greifen in Ufer oder Schwelle. */
import { PHYSIK } from '../engine/physik.js';
import { BACHFEIN } from '../spiel/bachfein.js';
import { mulberry } from './wandschaden.js';
import { querpunkt, strahlanteil, type Wildbach } from './wildbach.js';

type Punkt = { x: number; y: number; z: number };
export type Stein = Punkt & { breit: number; tief: number; hoch: number; dreh: number; moos: number };
type Holz = { a: Punkt; b: Punkt; radius: number };
type Farn = Punkt & { mass: number; dreh: number; neigung: number; nx: number; nz: number };
type Tropfen = Punkt & { vx: number; vy: number; vz: number; phase: number; dauer: number };

export function uferlagen(bach: Wildbach, boden: (x: number, z: number) => number) {
  const { plan, punkt, faelle, laenge } = bach, wurf = mulberry(plan.saat);
  const spritzwurf = mulberry(plan.saat + 1);
  const fels: Stein[] = [], kies: Stein[] = [], holz: Holz[] = [], aeste: Holz[] = [], farn: Farn[] = [], gischt: Tropfen[] = [];
  const kraut: Farn[] = [], seggen: Farn[] = [], wurzeln: Holz[] = [];
  const ort = (s: number, q: number) => {
    const { x, z } = querpunkt(punkt(s), q);
    return { x, y: boden(x, z), z };
  };
  const frei = (s: number, seite: number) => s > plan.furt[0] - .35 && s < plan.furt[1] + .35
    || Math.abs(s - plan.querstamm + seite * plan.schraege) < .38;
  const stein = (s: number, q: number, b: number, h: number, t: number, moos: number, klein = false) => {
    const p = ort(s, q), achse = punkt(s);
    const dreh = Math.atan2(-achse.nz, achse.nx) + (wurf() - .5) * (klein ? 6 : 1.74);
    // Auf der flachen Kiesbank schauen nur die Kuppen heraus. Weiter
    // unten reicht die Strömung bis zwischen die größeren Uferblöcke.
    const freiHoehe = klein ? .14 : (q > 0 && s < plan.querstamm ? .25 : .36) + .19 * wurf();
    (klein ? kies : fels).push({ ...p, y: p.y + h * freiHoehe, breit: b, hoch: h, tief: t, dreh, moos });
  };
  for (const [i, k] of faelle.entries()) {
    const p = bach.aufprall[i];
    // Seitliche Schultern und unterschiedlich hohe, im Bett verzahnte Riegel.
    for (const seite of [-1, 1]) {
      const q = seite * k.breite / 2;
      if (!frei(k.s, seite)) {
        const mass = .42 + .65 * wurf() ** 2;
        stein(k.s, q * 1.12, mass, mass*(.76 + .42 * wurf()), .47 + .56 * wurf(), wurf());
        stein(k.s + .22, q * .96, .24 + .24 * wurf(), .31 + .21 * wurf(), .38 + .26 * wurf(), 0);
      }
    }
    // Die Felsnase sitzt in der Lücke des Strahls. Ihr Sockel reicht ins
    // Bett, zwei niedrigere Schichten bilden die überströmten Schultern.
    const nase = k.fels * k.breite / 8;
    const sitz = ort(k.s, nase);
    const hub = Math.max(.22, k.krone - sitz.y + .08 + .10 * wurf());
    fels.push({ ...sitz, y: sitz.y + hub, hoch: 1.65 * hub, breit: .135 * k.breite,
      tief: .42 + .31 * wurf(), dreh: Math.atan2(-p.nz, p.nx) + .36 * (wurf() - .5), moos: .19 });
    for (const seite of [-1, 1]) {
      stein(k.s - .09, nase + seite * .18 * k.breite, .25 * k.breite, .19 + .12 * wurf(), .47, 0);
    }
    if (plan.totholz.includes(i)) {
      // In die Schwelle eingekeilt, die tiefere Scharte bleibt offen.
      const seite = i % 2 ? 1 : -1;
      holz.push({ a: ort(k.s - .26, seite * (k.breite / 2 + .26)),
        b: ort(k.s + .08, -seite * k.breite * .24), radius: .074 + .044 * wurf() });
    }
    // Kleine Spritzer erhalten einen Teil des Auftreffimpulses, nie mehr
    // als die Fallgeschwindigkeit. Phasen sind je Tropfen verschieden.
    const g = PHYSIK.schwerkraft;
    for (let j = 0; j < plan.gischtJeFall; j++) {
      const u = (spritzwurf() - .5) * 1.72;
      if (strahlanteil(k.fels, u) < .48) continue;
      const q = u * k.breite / 2, vor = .24 + .62 * spritzwurf(), quer = (spritzwurf() - .5) * 1.32;
      // Scheitel h = vy²/(2g). Nur ein Teil der Energie des senkrechten
      // Auftreffimpulses geht in den Sprühsaum über.
      const vy = Math.min(g * k.dauer * .59, Math.sqrt(2*g*plan.spritzhoehe)) * (.34 + .66 * spritzwurf());
      const { x, z } = querpunkt(p, q);
      const vx = p.nz * vor + p.nx * quer, vz = -p.nx * vor + p.nz * quer;
      if (boden(x, z) >= k.ziel) continue;
      // Schnitt mit dem geneigten Becken. Der Aufprall darf keinen
      // Tropfen jenseits der nächsten Krone oder am trockenen Ufer erzeugen.
      let dauer = 2 * vy / g;
      const landung = () => bach.profil(x + vx * dauer, z + vz * dauer);
      // Die schrägen Aufpralllinien verändern die vom Tropfen erreichte
      // Station. Den späteren Schnitt der Wurfparabel mit dem Pegel lösen.
      for (let n = 0; n < 3; n++) {
        const ende = landung();
        if (!ende || ende.s < k.fuss) break;
        dauer = (vy + Math.sqrt(vy * vy + 2 * g * (k.ziel - ende.pegel))) / g;
      }
      const ende = landung();
      if (!ende || ende.rand >= 0 || ende.s < k.fuss || ende.s >= (faelle[i+1]?.s ?? laenge) - .65
        || boden(x + vx * dauer, z + vz * dauer) >= ende.pegel) continue;
      gischt.push({ x, y: k.ziel, z, vx, vy, vz, phase: spritzwurf(), dauer });
    }
  }
  for (const block of bach.bloecke) {
    if (!block) continue;
    const { x, z, pegel, radius } = block;
    const hub = pegel - boden(x,z) + .48*radius;
    fels.push({ x, z, y: pegel + .48*radius, breit: 2*radius, tief: 2.3*radius,
      hoch: hub*1.52, dreh: wurf()*Math.PI, moos: 0 });
  }
  for (const seite of [-1, 1]) {
    // Gruppen von ineinander verkeilten Blöcken, dazwischen offene Kieszungen.
    for (let s = .85; s < laenge - 1; s += .86 + 1.63 * wurf()) {
      const zahl = 2 + Math.floor(4 * wurf()), mass = .36 + .86 * wurf() ** 1.4;
      const zunge = .87 * wurf();
      for (let j = 0; j < zahl; j++) {
        const t = s + .91 * wurf();
        if (frei(t, seite)) continue;
        const b = mass * (j ? .24 + .48 * wurf() : 1);
        const q = seite * (punkt(t).halb - .23 + zunge + .42 * wurf() - .24*b);
        stein(t, q, b, b * (.73 + .59 * wurf()), b * (.66 + .62 * wurf()), .38 + .62 * wurf());
      }
    }
  }
  for (let j = 0; j < laenge * plan.kiesJeMeter; j++) {
    const s = .68 + wurf() * (laenge - 1.6), p = punkt(s);
    const seite = wurf() < .5 ? 1 : -1;
    const bank = .5 + .5 * Math.sin(s * 2.3 + seite * 2.1);
    const q = seite * (wurf() < .38 ? p.halb * wurf() : p.halb - .19 + (.29 + .85 * bank) * wurf());
    const b = .045 + .198 * wurf() ** 2;
    stein(s, q, b, b * .52, b * .76, 0, true);
  }
  // Farn und Seggen wurzeln oberhalb des Mittelwassers. Die Wedel
  // neigen sich zum Licht über der Rinne. Hangseitig bleibt der Saum kurz.
  const gruen = mulberry(plan.saat + 2);
  for (const [liste, dichte] of [[farn, plan.farnJeMeter], [kraut, plan.krautJeMeter], [seggen, plan.krautJeMeter]] as const) {
    for (let j = 0; j < laenge*dichte; j++) {
      const s = .88 + gruen() * (laenge - 1.8), seite = gruen() < .61 ? -1 : 1;
      if (frei(s, seite)) continue;
      const a = punkt(s);
      if (a.flug) continue;
      const ab = .08 + (liste === seggen ? .39 : liste === farn ? .67 : .88)*gruen()**1.6;
      const p = ort(s, seite * (a.halb + ab));
      if (p.y < a.pegel + .018 || fels.some(f => Math.hypot(p.x - f.x, p.z - f.z) < .33*f.breit)
        || liste.some(f => Math.hypot(p.x - f.x, p.z - f.z) < (liste === farn ? .44 : .22))) continue;
      const mass = (liste === farn ? 1.20 : liste === seggen ? .56 : .33) * (.79 + gruen()*.74);
      const wuchs = seite < 0 ? 1 : s < plan.querstamm ? .46 : .68;
      liste.push({ ...p, y: p.y - .024, mass: mass*wuchs, dreh: gruen()*Math.PI*2,
        neigung: (.22 + .39*gruen())/(1+ab), nx: -seite*a.nx, nz: -seite*a.nz });
    }
  }
  // D1705. In Lücken des alten Saums streichen äußere Blattspreiten
  // über die Rinne. Eigene Saat, damit Stamm, Wurzeln und Tritte bleiben.
  if (BACHFEIN.ufer) {
    const saat = mulberry(plan.saat + 3);
    for (let j = 0; j < laenge * plan.fein.seggenJeMeter; j++) {
      const s = .88 + saat() * (laenge - 1.8), seite = saat() < .5 ? -1 : 1;
      if (frei(s, seite)) continue;
      const a = punkt(s);
      if (a.flug) continue;
      // Bei mittlerem Abfluss liegt der Wurzelhals über dem Pegel.
      // Ein kurzer Hochstand kann ihn überfluten.
      const ab = plan.kiessaum * (.17 + .53 * saat());
      const p = ort(s, seite * (a.halb + ab));
      if (p.y < a.pegel + .018 || p.y > a.pegel + .18
        || fels.some(f => Math.hypot(p.x-f.x, p.z-f.z) < .42 * f.breit)
        || seggen.some(f => Math.hypot(p.x-f.x, p.z-f.z) < .22)) continue;
      seggen.push({ ...p, y: p.y - .024, mass: .52 + .23 * saat(), dreh: saat() * Math.PI * 2,
        neigung: .48 + .31 * saat(), nx: -seite*a.nx, nz: -seite*a.nz });
    }
  }
  // Unterspülte, verzweigte Wurzeln. Beide Enden greifen in den Boden,
  // die freigelegte Mitte folgt dem Abtrag an der Bank.
  for (let j = 0; j < laenge*plan.wurzelJeMeter; j++) {
    const s = 1 + gruen()*(laenge-2), seite = gruen() < .72 ? -1 : 1;
    const a = punkt(s);
    if (a.flug || frei(s, seite) || punkt(s+.38).flug) continue;
    const fuss = ort(s, seite*(a.halb+.54));
    const knie = ort(s+.13, seite*(punkt(s+.13).halb+.23));
    fuss.y -= .04; knie.y += .065;
    wurzeln.push({ a: fuss, b: knie, radius: .047 });
    for (const t of [s-.14,s+.38]) {
      const ende = ort(t, seite*(punkt(t).halb+.02));
      ende.y -= .035;
      if (Math.abs(ende.y-knie.y) < .42) wurzeln.push({ a: knie, b: ende, radius: .019+.014*gruen() });
    }
  }
  // Ein schräg über das Becken gefallener, beidseitig eingeklemmter Stamm.
  const s = plan.querstamm, r = plan.radius;
  const auflager = (seite: number) => {
    const t = s - seite * plan.schraege, p = ort(t, seite * (punkt(t).halb + .55));
    p.y += r * .48;
    return p;
  };
  const a = auflager(-1), b = auflager(1);
  holz.push({ a, b, radius: r });
  // Die Stümpfe setzen in der Stammachse an, die Wurzeln am dicken Ende.
  const achse = punkt(s);
  for (let i = 0; i < 22; i++) {
    const wurzel = i < 13;
    const t = wurzel ? .015 + .13 * wurf() : .21 + .73 * wurf();
    const hals = { x: a.x + (b.x-a.x)*t, y: a.y + (b.y-a.y)*t, z: a.z + (b.z-a.z)*t };
    // Kurze Astbrüche, längere Wurzeln, die sich am unteren Auflager
    // auffächern. Nur die äußeren Wurzelenden greifen wieder ins Ufer.
    const vor = (i % 2 ? -1 : 1) * (.17 + (wurzel ? .53 : .28) * wurf());
    const quer = wurzel ? -.14 - .44 * wurf() : .18;
    const ende = {
      x: hals.x + achse.nz * vor + achse.nx * quer,
      y: hals.y + (wurzel ? -.37 + .68 * wurf() : -.13 + .46 * wurf()),
      z: hals.z - achse.nx * vor + achse.nz * quer,
    };
    if (wurzel && i % 3 === 0) {
      const grund = boden(ende.x, ende.z);
      if (Math.abs(grund - hals.y) < .48) ende.y = grund - .04;
    }
    aeste.push({ a: hals, b: ende, radius: r * (.16 + .28 * wurf()) });
  }
  return { fels, kies, holz, aeste, wurzeln, farn, seggen, kraut, gischt };
}
