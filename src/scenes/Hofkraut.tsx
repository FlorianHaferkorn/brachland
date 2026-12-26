/** D747: Nesselherde und Blattkraut an verlassenen Höfen. Gezeichnet wird nur, was im Bild steht. */
import { PHYSIK_AKTIV } from '../engine/physik.js';
import { WIND_INSTANZ, mitWindfeld } from '../world/windfeld.js';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { SPIELPAUSE } from './spielbild.js';
import { useGLTF } from '@react-three/drei';
import { KRAUTARTEN, KRAUT_NAH, KRAUT_WEIT, krautInZelle, type Krautpflanze, type Krautstandort } from '../world/hofkraut.js';
import { mitDurchlicht } from '../world/ortlicht.js';

const PFAD = '/props/kraut_scan_hof.glb?v=747';
/** So viele Meter Weg bis zur neuen Auswahl; der Vorrat reicht entsprechend weiter. */
const NEU_AB = 4, PLATZ = 640;

export function krautMaterial(basis: THREE.MeshStandardMaterial, zeit: { value: number }): THREE.MeshStandardMaterial {
  const m = basis.clone();
  m.side = THREE.DoubleSide; m.transparent = false; m.depthWrite = true; m.alphaTest = .5;
  m.onBeforeCompile = sh => {
    mitWindfeld(sh);
    sh.uniforms.uZeit = zeit;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uZeit;')
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
#ifdef USE_INSTANCING
  // Der Stängel biegt sich quadratisch mit der Höhe; der Fuss steht fest.
  ${PHYSIK_AKTIV ? `${WIND_INSTANZ}
  transformed += windLokal * (.035 * transformed.y * transformed.y);` : `vec3 fuss = instanceMatrix[3].xyz;
  float boe = sin(uZeit * 1.7 + dot(fuss.xz, vec2(.31, .23))) + .4 * sin(uZeit * 4.1 + dot(fuss.xz, vec2(1.7, 2.3)));
  transformed.xz += .035 * boe * transformed.y * transformed.y;`}
#endif`);
    sh.fragmentShader = mitDurchlicht(sh.fragmentShader);
  };
  m.customProgramCacheKey = () => 'hofkraut';
  return m;
}

export function Hofkraut({ ort, ziel }: { ort: Krautstandort; ziel: React.RefObject<THREE.Object3D | null> }) {
  const { scene } = useGLTF(PFAD);
  const { gruppe, netze, zeit } = useMemo(() => {
    const zeit = { value: 0 }, gruppe = new THREE.Group(), materialien = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    scene.updateMatrixWorld(true);
    const netze = ['nah', 'fern'].map(stufe => KRAUTARTEN.map(art => {
      const quelle = scene.getObjectByName(`${art}_${stufe}`) as THREE.Mesh;
      const basis = quelle.material as THREE.MeshStandardMaterial;
      let material = materialien.get(basis);
      if (!material) { material = krautMaterial(basis, zeit); materialien.set(basis, material); }
      const mesh = new THREE.InstancedMesh(quelle.geometry, material, PLATZ);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0; mesh.frustumCulled = false; mesh.receiveShadow = true;
      mesh.userData.lage = quelle.matrixWorld.clone();
      gruppe.add(mesh);
      return mesh;
    }));
    return { gruppe, netze, zeit };
  }, [scene]);
  useEffect(() => () => {
    for (const m of new Set(netze.flat().map(n => n.material as THREE.Material))) m.dispose();
    for (const n of netze.flat()) n.dispose();
  }, [netze]);
  const zellen = useMemo(() => new Map<string, Krautpflanze | null>(), [ort]);
  const lauf = useRef({ x: Infinity, z: Infinity, ort: null as Krautstandort | null, pflanzen: [] as Krautpflanze[] });
  const hilfe = useMemo(() => ({ sicht: new THREE.Frustum(), pv: new THREE.Matrix4(), kugel: new THREE.Sphere(), m: new THREE.Matrix4(),
    p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(), auf: new THREE.Vector3(0, 1, 0) }), []);

  useFrame(({ camera }, dt) => {
    if (!SPIELPAUSE.an) zeit.value += dt;
    const mitte = ziel.current?.position, l = lauf.current;
    if (!mitte) return;
    if (l.ort !== ort || Math.hypot(l.x - mitte.x, l.z - mitte.z) >= NEU_AB) {
      l.x = mitte.x; l.z = mitte.z; l.ort = ort; l.pflanzen = [];
      const weit = KRAUT_WEIT + NEU_AB, gesehen = new Set<string>();
      for (let ix = Math.floor(l.x - weit); ix <= l.x + weit; ix++) for (let iz = Math.floor(l.z - weit); iz <= l.z + weit; iz++) {
        const schluessel = ix + ',' + iz;
        gesehen.add(schluessel);
        let p = zellen.get(schluessel);
        if (p === undefined) { p = krautInZelle(ix, iz, ort); zellen.set(schluessel, p); }
        if (p) l.pflanzen.push(p);
      }
      for (const k of zellen.keys()) if (!gesehen.has(k)) zellen.delete(k);
    }
    const { sicht, pv, kugel, m, p, q, s, auf } = hilfe;
    camera.updateMatrixWorld();
    sicht.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const stufe of netze) for (const n of stufe) n.count = 0;
    for (const k of l.pflanzen) {
      const d = Math.hypot(k.x - camera.position.x, k.z - camera.position.z);
      if (d > KRAUT_WEIT) continue;
      kugel.center.set(k.x, k.y + k.hoehe / 2, k.z); kugel.radius = .8;
      if (!sicht.intersectsSphere(kugel)) continue;
      const n = netze[d < KRAUT_NAH ? 0 : 1][k.art];
      if (n.count >= PLATZ) continue;
      const g = k.hoehe * (1 - THREE.MathUtils.smoothstep(d, KRAUT_WEIT * .8, KRAUT_WEIT));
      m.compose(p.set(k.x, k.y, k.z), q.setFromAxisAngle(auf, k.drehung), s.setScalar(g)).multiply(n.userData.lage);
      n.setMatrixAt(n.count++, m);
    }
    for (const stufe of netze) for (const n of stufe) {
      n.visible = n.count > 0;
      if (!n.count) continue;
      n.instanceMatrix.clearUpdateRanges(); n.instanceMatrix.addUpdateRange(0, n.count * 16); n.instanceMatrix.needsUpdate = true;
    }
  });
  return <primitive object={gruppe} />;
}
