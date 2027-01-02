/**
 * BRACHLAND — Bohlen über den Bach am Unterstand (D1080)
 *
 * Der Weg der Magd zum Schuppen quert bei x −58,2, z 23,8 den Bach (Bett: `bachplatz.ts`). Wer dort täglich
 * mit zwei Eimern geht, legt sich etwas hin: zwei gespaltene Bohlen, an beiden Ufern auf einem flachen Stein.
 * Maße in Metern. Die Oberseite ist Trittfläche für Magd, Spieler und Wolf, das Gelände bleibt unverändert.
 */
import * as THREE from 'three';
import { mulberry } from './props.js';

/** Mitte der Bohlen und Laufrichtung (Einheitsvektor), aus dem Weg `bach → schuppen` der Magd. */
export const STEG = { x: -58.196, z: 23.762, dx: .2545, dz: .9671, lang: 2.6, breit: .27, dick: .07, fuge: .035 };

/** Gespaltene Bohle entlang +z, Oberseite bei y = 0: Kanten folgen der Faser, Enden ungleich, Mitte leicht ausgetreten. */
export function bohle(saat: number, lang = STEG.lang, breit = STEG.breit, dick = STEG.dick): THREE.BufferGeometry {
  const wurf = mulberry(saat), n = 14, ort: number[] = [], uv: number[] = [], farbe: number[] = [], index: number[] = [];
  const a = wurf() * 6, b = wurf() * 6, schief = (wurf() - .5) * .09;
  // Querschnitt im Umlauf: [Seite −1…1, Tiefe 0…1]; die Unterkante ist gerundet wie ein halber Stamm.
  const schnitt = [[-1, .12], [-.94, 0], [-.3, .02], [.3, .02], [.94, 0], [1, .12], [.8, .8], [0, 1], [-.8, .8]];
  for (let i = 0; i <= n; i++) {
    const t = i / n, z = (t - .5) * lang;
    const links = .012 * Math.sin(t * 9 + a) + .006 * Math.sin(t * 23 + b), rechts = .012 * Math.sin(t * 8 + b) + .006 * Math.sin(t * 27 + a);
    const tritt = .008 * Math.sin(Math.PI * t);
    schnitt.forEach(([s, d], k) => {
      const ende = i === 0 || i === n ? (i ? 1 : -1) * (schief * s + .018 * Math.sin(k * 2.3 + a)) : 0;
      ort.push(s * breit / 2 + (s < 0 ? links : rechts) * Math.abs(s), -d * dick - (d < .05 ? tritt * (1 - Math.abs(s)) : 0), z + ende);
      uv.push(k * .09 + a, z * .8 + b);
      // Oben ausgegraut und abgetreten, unten nass und dunkel.
      const h = d > .5 ? .34 : .74 + .14 * Math.sin(t * 5 + k + a);
      farbe.push(h, h * .95, h * .88);
    });
  }
  const m = schnitt.length;
  for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) {
    const p = i * m + k, q = i * m + (k + 1) % m;
    index.push(p, p + m, q, q, p + m, q + m);
  }
  for (const [i, dreh] of [[0, 1], [n, -1]] as const) for (let k = 1; k < m - 1; k++) {
    const p = i * m;
    if (dreh > 0) index.push(p, p + k, p + k + 1); else index.push(p, p + k + 1, p + k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3));
  g.setIndex(index);
  // Harte Kanten zwischen Ober- und Seitenfläche, wie gespaltenes Holz sie hat.
  const hart = g.toNonIndexed();
  hart.computeVertexNormals();
  g.dispose();
  return hart;
}

/** Flacher Bachstein, Oberseite bei y = 0. */
export function flachstein(saat: number, breit: number, tief: number, hoch: number): THREE.BufferGeometry {
  const wurf = mulberry(saat), g = new THREE.IcosahedronGeometry(1, 3), p = g.getAttribute('position'), v = new THREE.Vector3();
  const a = wurf() * 6, b = wurf() * 6, c = wurf() * 6, uv: number[] = [], farbe: number[] = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const buckel = 1 + .10 * Math.sin(v.x * 3.1 + a) * Math.cos(v.z * 2.7 + b) + .05 * Math.sin(v.x * 7 + v.z * 6 + c);
    // Vom Wasser flach geschliffen: Die Oberseite wird bei einem Drittel der Höhe gekappt.
    const y = Math.min(v.y, .30 + .05 * Math.sin(v.x * 4 + c) + .03 * Math.sin(v.z * 6 + a));
    p.setXYZ(i, v.x * buckel * breit / 2, (y - .38) * hoch / 1.38, v.z * buckel * tief / 2);
    uv.push((v.x * breit + v.y * .3) * .9 + a, (v.z * tief + v.y * .4) * .9 + b);
    const h = .62 + .2 * Math.max(0, v.y);
    farbe.push(h, h, h * .97);
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3));
  g.computeVertexNormals();
  return g;
}

/** Der Felsscan ist voller blauer und gelber Flechten. Ein Bachstein ist blank gewaschen: Die Zeichnung bleibt, die Farbe kommt vom Material. */
export function steingrau(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
  // Die Schichtung des Scans liest sich auf einem halben Meter Stein wie Holz: halber Kontrast um den örtlichen Mittelwert.
  vec3 scan = mix(texture2D(map, vMapUv, 5.).rgb, texture2D(map, vMapUv).rgb, .45);
  diffuseColor.rgb *= mix(vec3(dot(scan, vec3(.30, .52, .18))), scan, .14) * 1.15 + .03;`);
  };
  m.normalScale.setScalar(.45);
  m.customProgramCacheKey = () => 'bachstein2';
  return m;
}

/** Lage der Bohlen und Auflagersteine. Die Bohlen liegen in einer Ebene, die nirgends unter das Gelände taucht. */
export function stegLagen(hoeheAn: (x: number, z: number) => number): { bohlen: THREE.Matrix4[]; steine: THREE.Matrix4[] } {
  const { x, z, dx, dz, lang, breit, dick, fuge } = STEG, halb = breit + fuge / 2;
  const boden = (s: number, q: number) => hoeheAn(x + dx * s + dz * q, z + dz * s - dx * q);
  const ende = (s: number) => Math.max(boden(s, -halb), boden(s, 0), boden(s, halb));
  const unten = ende(-lang / 2), oben = ende(lang / 2), steigung = (oben - unten) / lang;
  let hub = 0;
  for (let i = 0; i <= 12; i++) for (const q of [-halb, 0, halb]) {
    const s = (i / 12 - .5) * lang;
    hub = Math.max(hub, boden(s, q) - (unten + steigung * (s + lang / 2)));
  }
  const y = (s: number) => unten + steigung * (s + lang / 2) + hub + dick * .55;
  const vor = new THREE.Vector3(dx, steigung, dz).normalize(), quer = new THREE.Vector3(dz, 0, -dx).normalize(), auf = new THREE.Vector3().crossVectors(vor, quer).normalize();
  const lage = (s: number, q: number, tiefer: number) => new THREE.Matrix4().makeBasis(quer, auf, vor)
    .setPosition(x + dx * s + dz * q, y(s) - tiefer, z + dz * s - dx * q);
  return {
    bohlen: [-1, 1].map(k => lage(0, k * (breit + fuge) / 2, k > 0 ? 0 : .006)),
    steine: [-1, 1].map(k => lage(k * (lang / 2 - .2), 0, dick * .82)),
  };
}

/** D1494. Das gleiche Holz trägt die Tageswege auch außerhalb des Stücks. */
export function stegAmUnterstand(region: string | undefined, bewohner: boolean) {
  return region === 'oental' && bewohner;
}

/** Dieselben Bohlen, Auflager und Lagen für Szene und Wegprüfung. */
export function stegTeile(boden: (x: number, z: number) => number) {
  const lagen = stegLagen(boden);
  return [
    ...lagen.bohlen.map((lage, i) => ({ lage, netz: bohle(1080 + i), holz: true })),
    ...lagen.steine.map((lage, i) => ({ lage, netz: flachstein(1090 + i, .92, .46, .30), holz: false })),
  ];
}

const gelegt = new WeakSet<object>();
/** Meldet, dass der Steg auf diesem Gelände liegt; die Rückgabe nimmt ihn wieder weg. */
export function legeSteg(feld: object): () => void {
  gelegt.add(feld);
  return () => { gelegt.delete(feld); };
}

const weitere = new WeakMap<object, Set<(x: number, z: number) => boolean>>();
/** D1787: ein weiterer Steg auf diesem Gelände; die Rückgabe nimmt ihn wieder weg. */
export function meldeSteg(feld: object, traegt: (x: number, z: number) => boolean): () => void {
  let satz = weitere.get(feld); if (!satz) weitere.set(feld, satz = new Set()); satz.add(traegt);
  return () => { satz.delete(traegt); };
}

/** Steht jemand auf den Bohlen? Dort ist der Fuß trocken, obwohl darunter Wasser läuft. */
export function aufSteg(feld: object, x: number, z: number): boolean {
  const satz = weitere.get(feld); if (satz) for (const traegt of satz) if (traegt(x, z)) return true;
  if (!gelegt.has(feld)) return false;
  const ex = x - STEG.x, ez = z - STEG.z;
  return Math.abs(ex * STEG.dx + ez * STEG.dz) <= STEG.lang / 2 && Math.abs(ex * STEG.dz - ez * STEG.dx) <= STEG.breit + STEG.fuge;
}
