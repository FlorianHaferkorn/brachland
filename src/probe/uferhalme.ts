import * as THREE from 'three/webgpu';
import { Fn, attribute, cameraViewMatrix, mix, positionGeometry, positionPrevious, uniform, uv, vec2, vec3 } from 'three/tsl';
import { gesperrt } from '../world/bauwerke.js';
import type { HoehenFeld } from '../world/lod.js';
import type { Weltdaten } from '../world/osm.js';
import { mulberry, wegTest } from '../world/props.js';

/** Wind und Eigenkrümmung bewegen nur die Spitze. Alle Wurzeln bleiben ortsfest. */
export function baueUferhalme(
  welt: Weltdaten,
  feld: HoehenFeld,
  bodenhoehe: (x: number, z: number) => number,
) {
  const zufall = mulberry(532);
  const weg = wegTest(welt, feld);
  const wurzeln: number[] = [];
  const wuchs: number[] = [];
  const farben: number[] = [];
  const farbe = new THREE.Color();
  const gruen = new THREE.Color('#687b39');
  const dunkel = new THREE.Color('#3f5630');
  const trocken = new THREE.Color('#a29757');

  // Dieselbe Figur kann die Wiese von mehreren Seiten sehen. Die Flecken richten sich
  // nach Boden und Wasser, nicht an der Kamera oder an einem Randband aus.
  const raster = 0.125;
  for (let iz = 0; iz < 44 / raster; iz++) for (let ix = 0; ix < 64 / raster; ix++) {
    const x = 1038 + raster * (ix + zufall());
    const z = 858 + raster * (iz + zufall());
    const aussen = 1 - THREE.MathUtils.smoothstep(Math.hypot((x - 1069) / 31, (z - 880) / 21), 0.78, 1.06);
    if (aussen === 0 || feld.wasserTiefe(x, z) > 0.02 || weg(x, z) || gesperrt(x, z, 'streu')) continue;
    const biom = feld.biom(x, z);
    const bestand = biom === 'wiese' ? 1 : biom === 'gebuesch' ? 0.85 : biom === 'wald' ? 0.67 : 0;
    if (bestand === 0) continue;

    // Zwei überlagerte, schräg laufende Muster formen 0,7–6 m große Horste und offene Stellen.
    const fleck = 0.5 + 0.28 * Math.sin(x * 1.13 + z * 0.76)
      + 0.15 * Math.sin(x * 2.71 - z * 1.95) + 0.07 * Math.cos(x * 4.2 + z * 5.3);
    const horst = THREE.MathUtils.smoothstep(fleck, 0.34, 0.79);
    if (zufall() > aussen * bestand * (0.28 + 0.68 * horst)) continue;
    const gx = feld.hoehe(x + 0.45, z) - feld.hoehe(x - 0.45, z);
    const gz = feld.hoehe(x, z + 0.45) - feld.hoehe(x, z - 0.45);
    if (Math.hypot(gx, gz) > 0.65) continue;
    const nass = feld.wasserTiefe(x + 0.55, z) > 0.02 || feld.wasserTiefe(x - 0.55, z) > 0.02
      || feld.wasserTiefe(x, z + 0.55) > 0.02 || feld.wasserTiefe(x, z - 0.55) > 0.02;
    const amWeg = weg(x + 0.42, z) || weg(x - 0.42, z) || weg(x, z + 0.42) || weg(x, z - 0.42);
    const h = (0.14 + 0.48 * horst * Math.sqrt(zufall()) + 0.11 * zufall())
      * (nass ? 0.46 : amWeg ? 0.55 : 1);
    wurzeln.push(x, bodenhoehe(x, z) - 0.013, z);
    wuchs.push(h, 0.017 + 0.021 * zufall(), zufall() * 2 * Math.PI, 0.13 + 0.26 * zufall());
    farbe.copy(dunkel).lerp(gruen, 0.21 + 0.7 * zufall());
    if (zufall() < 0.21) farbe.lerp(trocken, 0.32 + 0.62 * zufall());
    farben.push(farbe.r, farbe.g, farbe.b);
  }

  const halm = new THREE.InstancedBufferGeometry();
  halm.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.5, 0, 0, 0.5, 0, 0, -0.39, 0.4, 0, 0.39, 0.4, 0, -0.15, 0.76, 0, 0.15, 0.76, 0, 0, 1, 0,
  ], 3));
  halm.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  halm.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 0.4, 1, 0.4, 0, 0.76, 1, 0.76, 0.5, 1], 2));
  halm.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6]);
  halm.setAttribute('wurzel', new THREE.InstancedBufferAttribute(new Float32Array(wurzeln), 3));
  halm.setAttribute('wuchs', new THREE.InstancedBufferAttribute(new Float32Array(wuchs), 4));
  halm.setAttribute('halmfarbe', new THREE.InstancedBufferAttribute(new Float32Array(farben), 3));
  halm.instanceCount = wurzeln.length / 3;
  const rahmen = new THREE.Box3();
  const punkt = new THREE.Vector3();
  for (let i = 0; i < wurzeln.length; i += 3) rahmen.expandByPoint(punkt.fromArray(wurzeln, i));
  halm.boundingBox = rahmen.expandByScalar(1);
  halm.boundingSphere = rahmen.getBoundingSphere(new THREE.Sphere());

  const material = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.92 });
  const zeit = uniform(0);
  const vorzeit = uniform(0);
  const wurzel = attribute<'vec3'>('wurzel', 'vec3');
  const daten = attribute<'vec4'>('wuchs', 'vec4');
  const winkel = daten.z;
  const quer = vec2(winkel.cos(), winkel.sin());
  const vor = vec2(quer.y.negate(), quer.x);
  const y = positionGeometry.y;
  const windrichtung = vec2(0.8, 0.6);
  const halmposition = (sekunden: THREE.Node<'float'>) => {
    const boe = wurzel.xz.dot(windrichtung).mul(0.78).sub(sekunden.mul(1.7)).sin().mul(0.125).add(0.18);
    const rascheln = sekunden.mul(3.2).add(winkel).sin().mul(0.027);
    const biegung = vor.mul(daten.w).add(windrichtung.mul(boe.add(rascheln))).mul(y.mul(y)).mul(daten.x);
    const offset = quer.mul(positionGeometry.x.mul(daten.y)).add(biegung);
    return wurzel.add(vec3(offset.x, daten.x.mul(y).sub(biegung.length().mul(y).mul(0.18)), offset.y));
  };
  material.positionNode = Fn(() => {
    // TRAA muss die vorige Weltposition einschließlich Windphase kennen.
    positionPrevious.assign(halmposition(vorzeit));
    return halmposition(zeit);
  })();
  // Blattflächen von beiden Seiten gleich beleuchten, mit dunklem Fuß und matter Mittelrippe.
  material.normalNode = vec3(0, 1, 0).transformDirection(cameraViewMatrix);
  const mitte = uv().x.sub(0.5).abs().mul(2);
  const rippe = mitte.oneMinus().pow(5).mul(0.12).add(0.88);
  material.colorNode = attribute<'vec3'>('halmfarbe', 'vec3').mul(mix(0.43, 1.1, uv().y)).mul(rippe);
  const mesh = new THREE.Mesh(halm, material);
  mesh.receiveShadow = true;
  return {
    mesh, anzahl: halm.instanceCount,
    setzeZeit(sekunden: number) {
      vorzeit.value = zeit.value;
      zeit.value = sekunden;
    },
  };
}
