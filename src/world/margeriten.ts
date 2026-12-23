/**
 * D755: Schafgarbe und Wiesen-Margeriten am Mauerfuß und am Becken der Felsmulde, an den Stellen des Zielbilds. Beide
 * blühen bis in den Oktober. Die Schafgarbe trägt flache weiße Dolden von 8 bis 14 cm, sie sind aus 16 m noch zu sehen;
 * die Margerite ist 4 bis 6 cm breit. Ein Netz mit rund zehntausend Dreiecken; die Höhe kommt vom nächsten Halm der gesetzten Pflanzen.
 */
import * as THREE from 'three';
import { mulberry } from './props.js';

/** Horste in Weltmetern (x, z), aus der Abnahmekamera zurückgerechnet. */
const HORSTE = [[-796.6, 596.1], [-796.9, 597.0], [-797.2, 601.2], [-797.8, 601.9], [-799.9, 603.4], [-798.6, 598.6]] as const;
const JE_HORST = 24;

/** `boden` sind Fußpunkte vorhandener Pflanzen, relativ zum Ursprung des Bauwerks. */
export function baueMargeriten(boden: readonly THREE.Vector3[], ursprung: { x: number; z: number }, material: THREE.Material): THREE.Mesh {
  const ort: number[] = [], farbe: number[] = [], normale: number[] = [];
  const zufall = mulberry(755);
  const ecke = (p: THREE.Vector3, n: THREE.Vector3, f: readonly number[]) => { ort.push(p.x, p.y, p.z); normale.push(n.x, n.y, n.z); farbe.push(...f); };
  const WEISS = [.94, .94, .90], GELB = [.55, .42, .06], GRUEN = [.05, .09, .02];
  const u = new THREE.Vector3(), v = new THREE.Vector3(), n = new THREE.Vector3();
  for (const [hx, hz] of HORSTE) for (let i = 0; i < JE_HORST; i++) {
    const w = zufall() * 2 * Math.PI, r = .42 * Math.sqrt(zufall());
    const x = hx - ursprung.x + r * Math.cos(w), z = hz - ursprung.z + r * Math.sin(w);
    let fuss: THREE.Vector3 | undefined, nah = 4;
    for (const b of boden) { const d = (b.x - x) ** 2 + (b.z - z) ** 2; if (d < nah) { nah = d; fuss = b; } }
    if (!fuss) continue;
    const dolde = i % 5 < 3, hoch = (dolde ? .42 : .34) + .26 * zufall();
    // Die Blüte schaut nach oben und etwas zur Seite.
    n.set(zufall() - .5, 1.1, zufall() - .5).normalize();
    u.set(1, 0, 0).cross(n).normalize(); v.copy(n).cross(u);
    const mitte = new THREE.Vector3(x + .04 * (zufall() - .5), fuss.y + hoch, z + .04 * (zufall() - .5));
    const punkt = (winkel: number, weite: number, ab = 0) => mitte.clone().addScaledVector(u, weite * Math.cos(winkel)).addScaledVector(v, weite * Math.sin(winkel)).addScaledVector(n, ab);
    const weit = .028 + .008 * zufall();
    if (dolde) {
      // Schirm aus vielen kleinen Körbchen, in der Mitte etwas höher, am Rand locker.
      const schirm = .042 + .026 * zufall();
      for (let k = 0; k < 26; k++) {
        const a = k * 2.39996, q = schirm * Math.sqrt((k + .5) / 26), kern = punkt(a, q, .012 * (1 - (q / schirm) ** 2) + .005 * zufall()), gross = .0075 + .004 * zufall(), dreh = zufall() * 6;
        for (let b = 0; b < 4; b++) {
          const e = (w: number) => kern.clone().addScaledVector(u, gross * Math.cos(w)).addScaledVector(v, gross * Math.sin(w));
          ecke(kern, n, WEISS); ecke(e(dreh + b * Math.PI / 2), n, WEISS); ecke(e(dreh + (b + 1) * Math.PI / 2), n, WEISS);
        }
      }
    } else for (let b = 0; b < 9; b++) {
      const a = b * 2 * Math.PI / 9;
      const innen = punkt(a, .001), l = punkt(a - .30, weit * .8, .002), s = punkt(a, weit, .001), re = punkt(a + .30, weit * .8, .002);
      ecke(innen, n, WEISS); ecke(l, n, WEISS); ecke(s, n, WEISS);
      ecke(innen, n, WEISS); ecke(s, n, WEISS); ecke(re, n, WEISS);
    }
    if (!dolde) for (let b = 0; b < 5; b++) { ecke(punkt(0, 0, .006), n, GELB); ecke(punkt(b * 2 * Math.PI / 5, weit * .3, .003), n, GELB); ecke(punkt((b + 1) * 2 * Math.PI / 5, weit * .3, .003), n, GELB); }
    const seite = new THREE.Vector3(1, 0, 0), unten = new THREE.Vector3(x, fuss.y - .02, z);
    ecke(unten.clone().addScaledVector(seite, -.0015), n, GRUEN); ecke(unten.clone().addScaledVector(seite, .0015), n, GRUEN); ecke(mitte, n, GRUEN);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normale, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3));
  const netz = new THREE.Mesh(g, material);
  netz.name = 'Margeriten'; netz.receiveShadow = true;
  return netz;
}
