/** Felskammer an der Biber. Die Position bezeichnet die dokumentierte Klause;
 * Grundriss und heutiger Einsturz sind eine Rekonstruktion im Gelände der Spielzeit. */
import * as THREE from 'three';
import daten from '../../content/biberklause.json';
import { hoeheAufFlaeche, type Feinrelief, type HoehenFeld } from './lod.js';
import { mulberry } from './props.js';

type Punkt = [number, number, number];
export function lageDerKlause(bbox: readonly number[], feld: HoehenFeld) {
  const [s, w, n, o] = bbox;
  const x = ((daten.ort[1] - w) / (o - w) - 0.5) * feld.breiteMeter;
  const z = ((n - daten.ort[0]) / (n - s) - 0.5) * feld.tiefeMeter;
  const grund = (a: number, b: number) => hoeheAufFlaeche(feld, a, b);
  const y = grund(x, z);
  const dx = grund(x - 2, z) - grund(x + 2, z),
    dz = grund(x, z - 2) - grund(x, z + 2);
  const richtung = Math.atan2(dx, dz),
    c = Math.cos(richtung),
    t = Math.sin(richtung);
  const lokal = (a: number, b: number) => [(a - x) * c - (b - z) * t, (a - x) * t + (b - z) * c] as const;
  const welt = (u: number, v: number) => [x + c * u + t * v, z - t * u + c * v] as const;
  const rand = (wert: number) => {
    const a = Math.max(0, Math.min(1, wert));
    return a * a * (3 - 2 * a);
  };
  // Der ansteigende Hang bleibt am Höhlenrücken geschlossen. Nur die begehbare Mulde abtragen.
  const relief: Feinrelief = {
    umfasst: (a, b, r) => Math.abs(a - x) < 8 + r && Math.abs(b - z) < 8 + r,
    versatz: (a, b) => {
      const [u, v] = lokal(a, b);
      const innen = rand((3.7 - Math.abs(u)) / 0.9) * rand((v + 5) / 1.1) * rand((3 - v) / 1.8);
      return innen * Math.min(0, y - 0.6 - v * 0.13 - grund(a, b));
    },
  };
  const sperren: Punkt[] = [];
  function sperrlinie(u0: number, v0: number, u1: number, v1: number) {
    const n = Math.ceil(Math.hypot(u1 - u0, v1 - v0) / 0.42);
    for (let i = 0; i <= n; i++) {
      const [a, b] = welt(u0 + ((u1 - u0) * i) / n, v0 + ((v1 - v0) * i) / n);
      sperren.push([a, b, 0.34]);
    }
  }
  const breite = daten.mundbreite / 2,
    tiefe = daten.kammertiefe;
  sperrlinie(-breite - 0.42, 1, -1.95, -tiefe);
  sperrlinie(breite + 0.3, 0.65, 1.88, -tiefe);
  sperrlinie(-1.95, -tiefe, 1.88, -tiefe);
  return {
    x,
    y,
    z,
    richtung,
    welt,
    lokal,
    relief,
    sperren,
    freihalten(a: number, b: number, puffer = 0) {
      const [u, v] = lokal(a, b);
      return Math.abs(u) < 4.0 + puffer && v > -5.2 - puffer && v < 2.8 + puffer;
    },
  };
}
export type Klause = ReturnType<typeof lageDerKlause>;

export function baueKammer(lage: Klause, feld: HoehenFeld) {
  const pos: number[] = [],
    uv: number[] = [],
    farben: number[] = [];
  const zufall = mulberry(187009);
  function dreieck(a: Punkt, b: Punkt, c: Punkt, hell: number) {
    const n = new THREE.Vector3()
      .subVectors(new THREE.Vector3(...b), new THREE.Vector3(...a))
      .cross(new THREE.Vector3().subVectors(new THREE.Vector3(...c), new THREE.Vector3(...a)));
    const boden = Math.abs(n.y) > Math.abs(n.z) && Math.abs(n.y) > Math.abs(n.x);
    const quer = Math.abs(n.x) > Math.abs(n.z);
    const ton = 0.99 + 0.02 * zufall();
    for (const p of [a, b, c]) {
      pos.push(...p);
      const tief = Math.max(0, Math.min(1, (p[2] + 3.6) / 4.3));
      const band = Math.sin(p[1] * 3.8 + p[0] * 0.36 + Math.sin(p[2] * 1.3) * 0.52);
      const feucht = Math.max(0, Math.min(1, (0.74 - p[1]) * 0.64 + 0.28 * Math.sin(p[0] * 1.9 - p[2])));
      const licht = hell * (0.78 + 0.32 * tief) * ton * (0.91 + 0.072 * band);
      farben.push(
        licht * (1.12 - 0.25 * feucht),
        licht * (1.03 - 0.11 * feucht),
        licht * (0.89 - 0.17 * feucht),
      );
      uv.push((boden || !quer ? p[0] : p[2]) / 0.69, (boden ? p[2] : p[1]) / 0.69);
    }
  }
  const band = (a: Punkt[], b: Punkt[], hell: number) => {
    for (let i = 1; i < a.length; i++) {
      dreieck(a[i - 1], a[i], b[i], hell);
      dreieck(a[i - 1], b[i], b[i - 1], hell);
    }
  };
  const h = daten.lichteHoehe,
    w = daten.mundbreite / 2;
  // Ungleich breite Schultern, niedrige Schichtdecke, seitlich auslaufende Bank.
  const umriss = [
    [-1.08, -1.15],
    [-1.03, -0.2],
    [-1.02, 0.12],
    [-0.99, 0.4],
    [-1.03, 0.54],
    [-0.93, 0.62],
    [-0.9, 0.8],
    [-0.81, 0.89],
    [-0.65, 0.91],
    [-0.51, 0.99],
    [-0.39, 0.96],
    [-0.24, 0.99],
    [-0.11, 0.94],
    [0.03, 0.99],
    [0.15, 0.975],
    [0.26, 0.92],
    [0.4, 0.95],
    [0.51, 0.88],
    [0.67, 0.89],
    [0.74, 0.81],
    [0.8, 0.77],
    [0.83, 0.61],
    [0.94, 0.56],
    [0.95, 0.38],
    [0.92, 0.26],
    [1, 0.17],
    [1.03, -0.09],
    [1.12, -1.15],
  ];
  function ring(tiefe: number, breite: number, hoehe: number, aussen: boolean): Punkt[] {
    return umriss.map(([u, v], i) => [
      u * w * breite + (zufall() - 0.5) * 0.24,
      -0.48 + v * h * hoehe + (zufall() - 0.5) * 0.16,
      tiefe + (zufall() - 0.5) * 0.14 + Math.sin(i * 0.51) * 0.15 + (aussen ? 0.25 * u : 0),
    ]);
  }
  const mund = ring(0.56, 1, 1, false),
    mitte = ring(-1.25, 0.92, 1.04, false);
  const hinten = ring(-daten.kammertiefe, 0.79, 0.92, false);
  band(mund, mitte, 0.91);
  band(mitte, hinten, 0.79);
  const grund: Punkt = [-0.42, 0.28, -daten.kammertiefe - 0.62];
  for (let i = 1; i < hinten.length; i++) dreieck(hinten[i - 1], grund, hinten[i], 0.69);
  // Die Felsstirn ist eine geschlossene Bank. Alle Höhenstufen teilen dieselbe
  // Bruchlinie. Unabhängig verwürfelte Tiefen erzeugen dünne Dreiecke am Portal.
  const stirn = (breite: number, hoehe: number, versatz: number): Punkt[] =>
    mund.map(([u, y, v]) => [
      u * breite,
      (y + 0.48) * hoehe - 0.48,
      v + versatz + (breite-1) * (0.18*Math.sin(u*1.6)+0.13*u),
    ]);
  const lippe = stirn(1.13, 1.14, 0.34);
  const haupt = stirn(1.76, 1.45, -0.06);
  const hang = stirn(2.5, 1.76, -4.1);
  band(mund, lippe, 0.95);
  band(lippe, haupt, 1.03);
  band(haupt, hang, 1);
  // Den Rücken und die seitlichen Keile unter dem tatsächlichen Gelände schließen.
  const erde = hang.map(([u, , v]): Punkt => {
    const [a, b] = lage.welt(u, v - 3.1);
    return [u, feld.hoehe(a, b) - lage.y - 0.6, v - 3.1];
  });
  band(hang, erde, 0.86);
  for (const seite of [0, mund.length - 1]) {
    const rand = [mund, lippe, haupt, hang, erde].map((r) => r[seite]);
    const sohle = rand.map(([u, , v]): Punkt => {
      const [a, b] = lage.welt(u, v);
      return [u, feld.hoehe(a, b) - lage.y - 2, v];
    });
    band(rand, sohle, 0.85);
  }
  // Wasser weitet weichere, leicht einfallende Lagen aus. Mehrere auskeilende
  // Bänke tragen einen gebrochenen Vorsprung vor der zurückgesetzten Wand.
  for (const seite of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const vorn = 1.04 - zufall() * 1.65,
        ende = -2.9 - zufall() * 0.62;
      const oben: Punkt[] = [],
        kante: Punkt[] = [],
        unter: Punkt[] = [];
      const h = -0.18 + k * 0.65 + (zufall() - 0.5) * 0.24;
      for (let j = 0; j <= 8; j++) {
        const f = j / 8,
          v = vorn + (ende - vorn) * f;
        const u = (2.44 - 0.49 * f - 0.23 * Math.max(0, h)) * (1 + 0.035 * Math.sin(k * 2 + f * 10));
        const hub = h + 0.16 * f + 0.055 * Math.sin(f * 13 + k);
        const tiefe = (0.1 + 0.14 * zufall()) * Math.sin(Math.PI * (0.06 + 0.88 * f));
        oben.push([seite * (u + 0.19), hub + 0.08, v]);
        kante.push([seite * (u - tiefe), hub, v]);
        unter.push([seite * (u + 0.15), hub - 0.14 - 0.14 * zufall(), v - 0.04]);
      }
      band(oben, kante, 0.96);
      band(kante, unter, 0.86);
    }
  }
  // Eingestürztes Geröll: kurze flache Splitter und gerundete Kiesel am Wandfuß, Mitte begehbar.
  for (let i = 0; i < 78; i++) {
    const u = (zufall() < 0.5 ? -1 : 1) * (0.95 + zufall() * 2.9),
      v = -2.7 + zufall() * 5.4;
    const [a, b] = lage.welt(u, v),
      y = hoeheAufFlaeche(feld, a, b) - lage.y - 0.035;
    const r = 0.045 + 0.34 * zufall() ** 2,
      h = r * (0.29 + zufall() * 0.64),
      winkel = zufall() * 6.28;
    const saum: Punkt[] = Array.from({ length: 6 }, (_, j) => {
      const a = winkel + (j * Math.PI) / 3,
        radius = r * (0.68 + 0.54 * zufall());
      return [u + Math.cos(a) * radius, y, v + Math.sin(a) * radius * 0.76];
    });
    const oben: Punkt = [u + r * 0.15, y + h, v + r * 0.08];
    for (let j = 0; j < 6; j++) dreieck(saum[j], oben, saum[(j + 1) % 6], 0.97);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(farben, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  // Gemeinsame Knoten über UV-Nähte hinweg glätten, harte Bruchkanten erhalten.
  const normalen = g.getAttribute('normal');
  const nachbarn = new Map<string, THREE.Vector3[]>();
  const ecke = (i: number) => pos.slice(3 * i, 3 * i + 3).join(',');
  for (let i = 0; i < normalen.count; i++) {
    const id = ecke(i),
      n = new THREE.Vector3().fromBufferAttribute(normalen, i);
    const liste = nachbarn.get(id);
    if (liste) liste.push(n);
    else nachbarn.set(id, [n]);
  }
  for (let i = 0; i < normalen.count; i++) {
    const n = new THREE.Vector3().fromBufferAttribute(normalen, i),
      summe = n.clone();
    for (const nn of nachbarn.get(ecke(i))!) if (n.dot(nn) > 0.43) summe.add(nn);
    summe.normalize();
    normalen.setXYZ(i, summe.x, summe.y, summe.z);
  }
  g.computeBoundingSphere();
  return g;
}
