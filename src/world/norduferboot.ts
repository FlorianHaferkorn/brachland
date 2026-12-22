/** Geklinkerter Kahn auf zwei Böcken. Die Ausgabe des Werks liegt unter dem Kiel. */
import * as THREE from 'three';
import { mulberry } from './props.js';

type Punkt = [number, number, number];

export function norduferboot(offen: boolean): THREE.BufferGeometry {
  const pos: number[] = [], rgb: number[] = [];
  const zufall = mulberry(941);
  function dreieck(a: Punkt, b: Punkt, c: Punkt, farbe: THREE.Color) {
    pos.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) rgb.push(farbe.r, farbe.g, farbe.b);
  }
  function bauteil(g: THREE.BufferGeometry, hex: string, ort: Punkt, z = 0, x = 0) {
    const f = new THREE.Color(hex);
    g.rotateX(x).rotateZ(z).translate(...ort);
    const p = g.getAttribute('position');
    for (let i = 0; i < (g.index?.count ?? p.count); i++) {
      const k = g.index?.getX(i) ?? i;
      pos.push(p.getX(k), p.getY(k), p.getZ(k));
      rgb.push(f.r, f.g, f.b);
    }
    g.dispose();
  }
  const brett = (masse: Punkt, farbe: string, ort: Punkt, z = 0, x = 0) =>
    bauteil(new THREE.BoxGeometry(...masse), farbe, ort, z, x);
  const pech = '#2c2720', holz = '#967350', eisen = '#5c5649', rost = '#985439';
  const achse = -0.36, mitte = -0.52;
  // Kiel oben. Vom schmalen Steven zur bauchigen Mitte und zum Spiegel.
  function rumpf(t: number, winkel: number, seite: number, versatz: number): Punkt {
    const breite = .47 * (1 - Math.pow(1 - t, 3) - .38 * Math.pow(t, 4));
    return [achse + 2.92 * (t - .5),
      .81 + .105 * Math.pow(1 - t, 5) + .05 * Math.pow(t, 4) + (.43 + versatz) * Math.sin(winkel),
      mitte + seite * (breite + versatz) * Math.cos(winkel)];
  }
  // Mit jeder Planke überlappt die nächste um einige Millimeter. Farbe bricht
  // an den Kanten zuerst auf, entlang der Fasern bleiben längere Spuren stehen.
  for (const seite of [1, -1]) {
    const gesicht = (a: Punkt, b: Punkt, c: Punkt, d: Punkt, f: THREE.Color) => {
      if (seite === 1) { dreieck(a, b, d, f); dreieck(b, c, d, f); }
      else { dreieck(a, d, b, f); dreieck(b, d, c, f); }
    };
    for (let r = 0; r < 8; r++) {
      const unten = r * Math.PI / 16, oben = (r + 1) * Math.PI / 16;
      const farbe = new THREE.Color(r < 1 ? holz : r === 2 ? '#c1aa7d' : r < 6 ? '#52726a' : pech);
      farbe.multiplyScalar(.82 + zufall() * .32);
      for (let i = 0; i < 44; i++) {
        const a = i / 44, b = (i + 1) / 44;
        const p = (t: number, k: number, v = 0) => rumpf(t, unten + (oben - unten) * k, seite, .012 * (1 - k) + v);
        gesicht(p(a, 0), p(b, 0), p(b, 1), p(a, 1), farbe.clone().multiplyScalar(.92 + zufall() * .13));
        gesicht(p(a, 0, -.014), p(b, 0, -.014), p(b, 0), p(a, 0), new THREE.Color(pech));
        if (zufall() < .72) {
          const k = .06 + zufall() * .82;
          gesicht(p(a, k, .002), p(b, k + .02, .002), p(b, k + .035, .002),
            p(a, k + .01 + zufall() * .085, .002), new THREE.Color(zufall() < .45 ? holz : pech));
        }
      }
      const spiegel = new THREE.Color(holz).multiplyScalar(.74 + zufall() * .24);
      dreieck([achse + 1.46, .86, mitte], rumpf(1, unten, seite, 0), rumpf(1, oben, seite, 0), spiegel);
    }
  }
  for (const x of [achse - .89, achse + .89]) {
    const auflage = rumpf((x - achse) / 2.92 + .5, 0, 1, 0)[1];
    brett([.13, auflage - .73, 1.13], holz, [x, (.73 + auflage) / 2, mitte]);
    for (const s of [-1, 1]) {
      brett([.09, .76, .09], holz, [x, .37, mitte + s * .36], 0, -s * .21);
      brett([.102, .058, .104], eisen, [x, .68, mitte + s * .294], 0, -s * .21);
    }
    brett([.06, .08, .86], '#69513a', [x, .28, mitte]);
  }
  // Gefalztes Stahlblech, genietete Ecken, vier Räder und ein nach unten aufklappender Deckel.
  const lack = '#6d8276', innen = '#272929';
  brett([1.13, .53, .04], innen, [achse, .30, -.56]);
  for (const s of [-1, 1]) {
    brett([.04, .54, .58], lack, [achse + s * .545, .30, -.28]);
    brett([1.13, .036, .58], lack, [achse, .3 + s * .252, -.28]);
    brett([.07, .065, .57], eisen, [achse + s * .45, .033, -.27]);
    brett([.13, .048, .052], eisen, [achse + s * .34, .071, .039]);
  }
  brett([1.055, .445, .037], lack, [achse, offen ? .055 : .30, offen ? .245 : .025], 0, offen ? Math.PI / 2 : 0);
  if (!offen) {
    for (const s of [-1, 1]) {
      brett([1.026, .016, .018], '#9b9d88', [achse, .3 + s * .192, .051]);
      brett([.019, .374, .016], eisen, [achse + s * .504, .30, .052]);
      for (let i = 0; i < 5; i++)
        brett([.164, .012, .012], innen, [achse + s * .33, .29 - .033 * i, .05]);
    }
    brett([.30, .13, .035], innen, [achse, .347, .061]);
    for (let i = 0; i < 4; i++) {
      const x = achse + (i - 1.5) * .064;
      bauteil(new THREE.CylinderGeometry(.047, .047, .048, 10), '#d0b582', [x, .347, .083], Math.PI / 2);
      brett([.021, .009, .008], pech, [x, .347, .13]);
    }
    for (let i = 0; i < 78; i++) {
      const x = achse + (zufall() - .5) * 1.02, y = .483 - zufall() * .365;
      if (Math.abs(x - achse) < .17) continue;
      brett([.004 + zufall() * .021, .004 + zufall() * .008, .002], rost, [x, y, .045], zufall() - .5);
    }
  }
  // Aufgeschossene Leine an der linken Bordwand.
  for (let i = 0; i < 6; i++)
    bauteil(new THREE.TorusGeometry(.146 + i * .005, .012, 6, 24), '#af956c',
      [achse - .881 + .014 * Math.sin(i), .628, .049 + .016 * i], .12);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  return g;
}
