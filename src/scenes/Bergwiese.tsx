/** Überständer der Bergwiese um die Spielfigur (D1461, `?bergwiese=0` schaltet sie ab): Rispen, Altgras und Blüten in Gruppen, nah und fern als eigene Netze. */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GRASFLUSS_AN, ZEICHENFOLGE } from '../world/echt.js';
import { SPIELPAUSE } from './spielbild.js';
import { bestandsanteil, WIESE_NAH, WIESE_WEIT, SAMMELWEG, sammleWiese, strohmass, wiesenmass, wiesenplatz, nahanteil, WIESE_UEBERGABE, WINDRICHTUNG, type Wiesenpflanze } from '../world/bergwiese.js';
import { DORFWIESE, WIESENNETZE, hofnarbe, narbenstreu, scanwiese, NARBENARTEN } from '../world/dorfwiese.js';
import { rasenfeld, type Rasenort } from '../world/dorfrasen.js';
import { baueRasen, baueDorfrasen } from './Rasenstufen.js';
import { wiesenmaterial, wiesennetz } from '../world/bergwiesenbau.js';
import { BEWEGUNG } from '../spieler/tempo.js';
import type { Grasbestand } from '../spiel/schleichen.js';
import type { Krautstandort } from '../world/hofkraut.js';

const EINSATZ = .015, PLATZ = { nah: 320, fern: 1100 } as const;
const WIND = Math.atan2(-WINDRICHTUNG[1], WINDRICHTUNG[0]);

export function Bergwiese({ ort, ziel, gras, rasenort }: { rasenort?: Rasenort; gras?: Grasbestand; ort: Krautstandort; ziel: React.RefObject<THREE.Object3D | null> }) {
  const bau = useMemo(() => {
    const zeit = { value: 0 }, gruppe = new THREE.Group(), stoff = wiesenmaterial(zeit, GRASFLUSS_AN); gruppe.name = 'Bergwiese';
    const netze = (['nah', 'fern'] as const).map(stufe => WIESENNETZE.map((art, i) => {
      const reichweite = stufe === 'nah' ? WIESE_UEBERGABE : WIESE_WEIT;
      const platz = GRASFLUSS_AN ? wiesenplatz(art === 'wildeMoehre' && DORFWIESE
        ? Math.min(reichweite, DORFWIESE.radius) : reichweite) : PLATZ[stufe];
      const n = new THREE.InstancedMesh(wiesennetz(art, 1461 + i, stufe === 'fern'), stoff, platz);
      if (GRASFLUSS_AN) n.geometry.setAttribute('auslauf', new THREE.InstancedBufferAttribute(new Float32Array(platz), 1).setUsage(THREE.DynamicDrawUsage));
      if (stufe === 'fern') n.renderOrder = ZEICHENFOLGE.fernkraut;
      n.instanceMatrix.setUsage(THREE.DynamicDrawUsage); n.count = 0; n.frustumCulled = false; n.receiveShadow = true; gruppe.add(n); return n;
    }));
    return { zeit, gruppe, netze, alle: netze.flat(), entsorge: () => { stoff.dispose(); for (const n of netze.flat()) { n.geometry.dispose(); n.dispose(); } } };
  }, []);
  useEffect(() => bau.entsorge, [bau]);
  // Die Narbe ist ortsfest. Wind und Übergabe an die vorhandenen Graskarten
  // laufen auf der GPU. Die Sichtauswahl aktualisiert nur geänderte Bereiche.
  const narbe = useMemo(() => {
    if (!DORFWIESE) return;
    const bestand = hofnarbe(ort), material = wiesenmaterial(bau.zeit,false,true);
    const gruppe = new THREE.Group(), matrix = new THREE.Matrix4(), skala = new THREE.Vector3();
    const rasen = baueRasen(rasenfeld(ort),bau.zeit);
    gruppe.add(rasen.gruppe);
    const dorf = rasenort && baueDorfrasen(rasenort,bau.zeit);
    if (dorf) gruppe.add(dorf.gruppe);
    const netze = NARBENARTEN.map((art,i) => {
      const zellen = narbenstreu(bestand,art);
      const n = new THREE.InstancedMesh(wiesennetz(art,1635+i,false),material,zellen.length);
      n.name = art;
      n.receiveShadow = true;
      zellen.forEach(({x,y,z,mass,dreh},j) => {
        matrix.makeRotationY(dreh).scale(skala.setScalar(mass)).setPosition(x,y-.003,z);
        n.setMatrixAt(j,matrix);
      });
      n.computeBoundingSphere();
      gruppe.add(n);
      return n;
    });
    return { gruppe, netze, bestand, rasen, dorf,
      scan:undefined as Awaited<ReturnType<typeof import('./Dorfgras.js').ladeScanwiese>>,
      entsorge() {
      rasen.entsorge();
      dorf?.entsorge();
      for (const n of netze) { n.geometry.dispose(); n.dispose(); }
      material.dispose();
    }};
  },[ort,bau,rasenort]);
  useEffect(() => {
    if (!narbe) return;
    let aktiv = true;
    void import('./Dorfgras.js').then(({ladeScanwiese})=>
      aktiv ? ladeScanwiese(scanwiese(ort,narbe.bestand),bau.zeit) : undefined
    ).then(scan=>{
      if(!scan) return;
      if(!aktiv) return scan.entsorge();
      narbe.scan=scan;
      narbe.gruppe.add(scan.gruppe);
    }).catch(f=>console.warn('Gras am Werkstatthof fehlt',f));
    return ()=>{
      aktiv=false;
      if(narbe.scan) {
        narbe.gruppe.remove(narbe.scan.gruppe);
        narbe.scan.entsorge();
        narbe.scan=undefined;
      }
      narbe.entsorge();
    };
  },[narbe,bau,ort]);
  const spitzen = useMemo(() => gras && bau.netze[0].map((n, i) => {
    if (WIESENNETZE[i] !== 'rispe' && WIESENNETZE[i] !== 'altgras') return 0;
    n.geometry.computeBoundingBox();
    return n.geometry.boundingBox!.max.y;
  }), [gras, bau]);
  const zellen = useMemo(() => new Map<number, Wiesenpflanze | null>(), [ort]);
  const lauf = useRef({ x: Infinity, z: Infinity, ort: null as Krautstandort | null, pflanzen: [] as Wiesenpflanze[] });
  useEffect(() => {
    if (!gras) return;
    const l = lauf.current;
    return () => { gras.leere(); l.ort = null; };
  }, [gras]);
  const h = useMemo(() => ({ sicht: new THREE.Frustum(), pv: new THREE.Matrix4(), kugel: new THREE.Sphere(new THREE.Vector3(), .9), m: new THREE.Matrix4() }), []);
  useFrame(({ camera }, dt) => {
    if (!SPIELPAUSE.an) bau.zeit.value += dt;
    if (narbe) for (const n of narbe.netze) {
      const {center,radius} = n.boundingSphere!;
      n.visible = (camera.position.x-center.x)**2 + (camera.position.z-center.z)**2 < (16+radius)**2;
    }
    const mitte = ziel.current?.position, l = lauf.current; if (!mitte) return;
    if (l.ort !== ort || Math.hypot(l.x - mitte.x, l.z - mitte.z) >= SAMMELWEG) {
      const pflanzen = sammleWiese(mitte.x, mitte.z, ort, zellen, GRASFLUSS_AN, DORFWIESE);
      l.x = mitte.x; l.z = mitte.z; l.ort = ort; l.pflanzen = pflanzen;
      if (gras && spitzen) {
        gras.leere();
        for (const p of l.pflanzen) {
          if (!p.nurBild && spitzen[p.art] && Math.hypot(p.x - l.x, p.z - l.z) <= SAMMELWEG + BEWEGUNG.schleichen.halmAbstand)
            gras.setze(p.x, p.y, p.z, spitzen[p.art] * p.mass - EINSATZ);
        }
      }
    }
    camera.updateMatrixWorld(); h.sicht.setFromProjectionMatrix(h.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    narbe?.rasen.sichte(camera);
    narbe?.dorf?.sichte(camera);
    narbe?.scan?.sichte(camera);
    for (const n of bau.alle) n.count = 0;
    for (const p of l.pflanzen) {
      const weit = Math.hypot(p.x - mitte.x, p.z - mitte.z);
      if (weit > WIESE_WEIT || (!GRASFLUSS_AN && p.los > bestandsanteil(weit))) continue;
      h.kugel.center.set(p.x, p.y + .4, p.z); if (!h.sicht.intersectsSphere(h.kugel)) continue;
      const kamera = Math.hypot(p.x - camera.position.x, p.z - camera.position.z);
      if (GRASFLUSS_AN) {
        const mass = p.art < 2 ? strohmass(weit, p.los) : wiesenmass(weit, p.los);
        if (!mass) continue;
        const nah = nahanteil(weit, kamera);
        h.m.makeRotationY(WIND + p.dreh).scale(SKALA.setScalar(p.mass)).setPosition(p.x, p.y - .015, p.z);
        // Mit der Wurzel aus dem Flächenanteil bleibt die Summe der
        // quadrierten Maßstäbe auch in der kurzen Übergabe erhalten.
        if (nah > 0) setzePflanze(bau.netze[0][p.art], h.m, mass * Math.sqrt(nah));
        if (nah < 1) setzePflanze(bau.netze[1][p.art], h.m, mass * Math.sqrt(1 - nah));
        continue;
      }
      const n = bau.netze[kamera < WIESE_NAH ? 0 : 1][p.art];
      if (n.count >= n.instanceMatrix.count) continue;
      const g = p.mass * (1 - THREE.MathUtils.smoothstep(weit, WIESE_WEIT * .72, WIESE_WEIT)); if (g < .05) continue;
      h.m.makeRotationY(WIND + p.dreh).scale(SKALA.setScalar(g)).setPosition(p.x, p.y - EINSATZ, p.z); n.setMatrixAt(n.count++, h.m);
    }
    for (const n of bau.alle) {
      n.visible = n.count > 0;
      if (!n.count) continue;
      n.instanceMatrix.clearUpdateRanges(); n.instanceMatrix.addUpdateRange(0, n.count * 16); n.instanceMatrix.needsUpdate = true;
      if (GRASFLUSS_AN) {
        const a = n.geometry.getAttribute('auslauf') as THREE.InstancedBufferAttribute;
        a.clearUpdateRanges(); a.addUpdateRange(0, n.count); a.needsUpdate = true;
      }
    }
  });
  return <><primitive object={bau.gruppe} />{narbe && <primitive object={narbe.gruppe} />}</>;
}
const SKALA = new THREE.Vector3();

function setzePflanze(n: THREE.InstancedMesh, matrix: THREE.Matrix4, auslauf: number) {
  n.geometry.getAttribute('auslauf').setX(n.count, auslauf);
  n.setMatrixAt(n.count++, matrix);
}
