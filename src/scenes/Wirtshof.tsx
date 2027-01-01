/** D1410: Dorfwirtshaus aus dem Altbau-Baukasten und sein Hof (Vorgabe seit D1834, `?wirtshof=0` schaltet ab). Der Hausgenerator lässt das Haus dafür aus. */
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { baueAltbau } from '../world/altbau.js';
import { bauteilmaterial, glasmaterial, pfannenmaterial, wandmaterial } from '../world/altbaumaterial.js';
import type { Hausmass } from '../world/hausaufnahme.js';
import { baueHofboden, baueHofsachen } from '../world/hofsachen.js';
import { hofbodenmaterial } from '../world/hofbodenmaterial.js';
import { KRAUTARTEN } from '../world/hofkraut.js';
import { ECKE, FALLROHR, HOFSCHAEDEN, KERZENFENSTER, mauerkraut } from '../world/wirtshof.js';
import { krautMaterial } from './Hofkraut.js';
import { useSpielbild } from './spielbild.js';

const KRAUT = '/props/kraut_scan_hof.glb?v=747';
/** Ab hier fehlen Bank, Kraut und Hofboden; das Haus selbst bleibt so weit stehen wie die anderen Dorfhäuser. */
const HOF_WEIT = 80, HAUS_WEIT = 1100;

export function Wirtshof({ mass, hoehe }: { mass: Hausmass; hoehe: (x: number, z: number) => number }) {
  const { scene } = useGLTF(KRAUT);
  const bau = useMemo(() => {
    const haus = new THREE.Group(), hof = new THREE.Group(), weg: { dispose(): void }[] = [], zeit = { value: 0 };
    const b = baueAltbau(mass, {
      saat: 1716, stellen: HOFSCHAEDEN, streuung: .4, grund: hoehe, schein: [KERZENFENSTER], scheinAnteil: .05,
      fallrohre: [FALLROHR, ...mass.umriss.slice(2, -1)],
      // Einzeln gewölbte Pfannen nur auf der Fläche, die sich zum Hof neigt.
      nahdach: (x, z, nx, nz) => Math.hypot(x - ECKE.x, z - ECKE.z) < 16 && nx * ECKE.bx + nz * ECKE.bz > .2,
    });
    const netz = (in_: THREE.Group, g: THREE.BufferGeometry, m: THREE.Material, wirft: boolean) => {
      const n = new THREE.Mesh(g, m); n.castShadow = wirft; n.receiveShadow = true; n.matrixAutoUpdate = false; in_.add(n); weg.push(g); return n;
    };
    const wand = wandmaterial(b.karte), holz = bauteilmaterial('holz'), stein = bauteilmaterial('stein'), blech = bauteilmaterial('blech'), tuch = bauteilmaterial('tuch'), glas = glasmaterial(), fern = pfannenmaterial(false), nah = pfannenmaterial(true);
    weg.push({ dispose: wand.entsorge }, holz, stein, blech, tuch, glas, fern, nah);
    netz(haus, b.wand, wand.material, true); netz(haus, b.holz, holz, false); netz(haus, b.stein, stein, false); netz(haus, b.blech, blech, true);
    netz(haus, b.glas, glas, false); netz(haus, b.dach, fern, false); if (b.pfannen) netz(haus, b.pfannen, nah, false);
    // Schatten wirft der schlichte Dachkörper; 50.000 Pfannendreiecke in der Schattenkarte sähen genauso aus.
    const nurSchatten = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); weg.push(nurSchatten);
    netz(haus, b.schatten, nurSchatten, true).receiveShadow = false;

    const sachen = baueHofsachen(hoehe), erde = hofbodenmaterial(mass.boden, mass.dach.traufe - mass.boden); weg.push(erde);
    // Vor dem Gelände zeichnen: Was der Hofboden deckt, rechnet das teure Bodenmaterial nicht mehr.
    netz(hof, baueHofboden(hoehe), erde, false).renderOrder = -1;
    netz(hof, sachen.holz, holz, true); netz(hof, sachen.blech, blech, true); netz(hof, sachen.tuch, tuch, true);
    scene.updateMatrixWorld(true);
    const stoffe = new Map<THREE.Material, THREE.MeshStandardMaterial>(), pflanzen = mauerkraut(), o = new THREE.Object3D();
    KRAUTARTEN.forEach((art, i) => {
      const quelle = scene.getObjectByName(`${art}_nah`) as THREE.Mesh, basis = quelle.material as THREE.MeshStandardMaterial, lagen = pflanzen.filter(p => p.art === i);
      if (!lagen.length) return;
      let m = stoffe.get(basis);
      if (!m) { m = krautMaterial(basis, zeit); stoffe.set(basis, m); weg.push(m); }
      const n = new THREE.InstancedMesh(quelle.geometry, m, lagen.length); n.receiveShadow = true;
      lagen.forEach((p, k) => { o.position.set(p.x, hoehe(p.x, p.z), p.z); o.rotation.set(0, p.dreh, 0); o.scale.setScalar(p.hoehe); o.updateMatrix(); n.setMatrixAt(k, o.matrix.multiply(quelle.matrixWorld)); });
      n.computeBoundingSphere(); hof.add(n); weg.push(n);
    });
    return { haus, hof, zeit, entsorge: () => { for (const w of weg) w.dispose(); } };
  }, [mass, hoehe, scene]);
  useEffect(() => bau.entsorge, [bau]);
  useFrame(({ camera }) => {
    const d = Math.hypot(camera.position.x - ECKE.x, camera.position.z - ECKE.z);
    bau.haus.visible = d < HAUS_WEIT; bau.hof.visible = d < HOF_WEIT;
  });
  // In einer Spielpause steht auch der Wind.
  useSpielbild((_, dt) => { if (bau.hof.visible) bau.zeit.value += dt; });
  return <><primitive object={bau.haus} /><primitive object={bau.hof} /></>;
}
