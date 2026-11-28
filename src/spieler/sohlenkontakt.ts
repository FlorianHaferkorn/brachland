/** Kontaktpunkte des echten Stiefelnetzes. Ferse, Ballen und Seitenkanten folgen dem Original-Skinning. */
import * as THREE from 'three';
import { zweiKnochen } from './fussik.js';

type Bindepunkt = { knochen: THREE.Object3D; x: number; y: number; z: number; gewicht: number };

export function baueSohlenkontakt(figur: THREE.Object3D) {
  const proben: Bindepunkt[][][] = [[], []];
  const knochen = new Set<THREE.Object3D>();
  figur.traverse(m => {
    if (!(m instanceof THREE.SkinnedMesh) || !/_Feet(?:_Boots)?$/.test(m.name)) return;
    const pos = m.geometry.getAttribute('position'), ind = m.geometry.getAttribute('skinIndex'), gew = m.geometry.getAttribute('skinWeight');
    const p = new THREE.Vector3();
    for (const seite of ['_l', '_r']) {
      const punkte: { i: number; x: number; y: number; z: number }[] = [];
      const box = new THREE.Box3();
      for (let i = 0; i < pos.count; i++) {
        if (!m.skeleton.bones[ind.getX(i)].name.endsWith(seite)) continue;
        p.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix);
        punkte.push({ i, x:p.x, y:p.y, z:p.z }); box.expandByPoint(p);
      }
      if (!punkte.length) continue;
      const gewaehlt = new Set<number>();
      // Stützpunkte bei abrollender Ferse/Spitze und bis 45° geneigter Sohle.
      for (const steigung of [.3, 1]) for (let a = 0; a < 8; a++) {
        const dx = steigung * Math.cos(a*Math.PI/4), dz = steigung * Math.sin(a*Math.PI/4);
        let best = Infinity, index = 0;
        for (const v of punkte) {
          const h = v.y - v.x * dx - v.z * dz;
          if (h < best) { best = h; index = v.i; }
        }
        gewaehlt.add(index);
      }
      // Auf einer Stufe kann auch die Mitte der Sohle aufliegen.
      const raster = new Map<number, typeof punkte[number]>();
      for (const v of punkte) {
        const ix = +(v.x > (box.min.x+box.max.x)*.5);
        const iz = Math.min(3, Math.floor(4*(v.z-box.min.z)/(box.max.z-box.min.z)));
        const fach = iz*2 + ix;
        if (v.y < (raster.get(fach)?.y ?? Infinity)) raster.set(fach, v);
      }
      for (const v of raster.values()) gewaehlt.add(v.i);
      for (const i of gewaehlt) {
        const probe: Bindepunkt[] = [];
        for (let j = 0; j < 4; j++) {
          const gewicht = gew.getComponent(i,j);
          if (!gewicht) continue;
          const k = ind.getComponent(i,j), bone = m.skeleton.bones[k];
          p.fromBufferAttribute(pos,i).applyMatrix4(m.bindMatrix).applyMatrix4(m.skeleton.boneInverses[k]);
          knochen.add(bone); probe.push({ knochen: bone, x:p.x, y:p.y, z:p.z, gewicht });
        }
        proben[seite === '_l' ? 0 : 1].push(probe);
      }
    }
  });
  if (proben.some(fuss => !fuss.length)) return null;
  const beine = ['l','r'].map(seite => ['thigh', 'calf', 'foot'].map(name => figur.getObjectByName(name + '_' + seite)));
  // Beide Sohlen teilen Hüfte und Rücken. Jede Matrix der Beinketten einmal je Messung aufbauen.
  const kette = new Set<THREE.Object3D>();
  const einordnen = (k: THREE.Object3D) => {
    if (k === figur || kette.has(k)) return;
    if (k.parent) einordnen(k.parent);
    kette.add(k);
  };
  for (const k of knochen) einordnen(k);
  const beteiligte = [...kette], clip = [0,0], spalt = [0,0], hub = [0,0], last = [0,0];
  const ziel = new THREE.Vector3(), vorne = new THREE.Vector3(), drehung = new THREE.Quaternion();
  const messen = (werte: number[], hoehe?: (x: number, z: number) => number) => {
    figur.updateWorldMatrix(true, false);
    for (const k of beteiligte) k.updateWorldMatrix(false, false);
    for (let i = 0; i < 2; i++) {
      let tief = Infinity;
      for (const probe of proben[i]) {
        let x = 0, y = 0, z = 0;
        for (const p of probe) {
          const e = p.knochen.matrixWorld.elements, w = p.gewicht;
          y += w*(e[1]*p.x + e[5]*p.y + e[9]*p.z + e[13]);
          if (hoehe) {
            x += w*(e[0]*p.x + e[4]*p.y + e[8]*p.z + e[12]);
            z += w*(e[2]*p.x + e[6]*p.y + e[10]*p.z + e[14]);
          }
        }
        tief = Math.min(tief, hoehe ? y - hoehe(x,z) : y - figur.matrixWorld.elements[13]);
      }
      werte[i] = tief;
    }
  };
  return {
    /** Vor der Gelände-IK lesen. So kann eine hohe Bordkante den Schwungfuß nicht zum Standbein erklären. */
    liesSchritt() { messen(clip); },
    setze(hoehe: (x: number, z: number) => number) {
      messen(spalt, hoehe);
      const tiefer = Math.min(clip[0], clip[1]);
      const kontakt = 1 - THREE.MathUtils.smoothstep(tiefer, .038, .075);
      for (let i = 0; i < 2; i++) {
        last[i] = kontakt * (1 - THREE.MathUtils.smoothstep(clip[i] - tiefer, .006, .027));
        hub[i] = THREE.MathUtils.clamp(-spalt[i], -.25, .25) * (spalt[i] < 0 ? 1 : last[i]);
      }
      // Bei doppeltem Bodenkontakt zunächst zum tieferen Aufstand senken. Das andere Bein kann
      // sich zur höheren Stufe beugen; bergab müsste es sich sonst über seine Länge strecken.
      const stand = clip[0] < clip[1] ? 0 : 1, anderer = 1-stand;
      const becken = last[anderer] > .01 ? Math.min(hub[stand], hub[anderer]) : hub[stand];
      figur.position.y += becken;
      vorne.set(0,0,1).applyQuaternion(figur.getWorldQuaternion(drehung));
      for (let i = 0; i < 2; i++) {
        const anheben = hub[i] - becken;
        if (anheben <= .0005 || (last[i] < .01 && spalt[i] + becken >= 0)) continue;
        const [ober, unter, fuss] = beine[i];
        if (!ober || !unter || !fuss) continue;
        fuss.getWorldPosition(ziel); ziel.y += anheben;
        zweiKnochen(ober, unter, fuss, ziel, vorne);
      }
    },
  };
}
