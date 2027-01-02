/** D747: Nesselherde und Blattkraut an verlassenen Höfen. Gezeichnet wird nur, was im Bild steht. */
import { mitLiegegras } from '../world/grasfluss.js';
import { PHYSIK_AKTIV } from '../engine/physik.js';
import { WIND_INSTANZ, mitWindfeld } from '../world/windfeld.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { SPIELPAUSE, useSpielbild } from './spielbild.js';
import { useGLTF } from '@react-three/drei';
import { KRAUTARTEN, KRAUT_NAH, KRAUT_WEIT, krautInZelle, krautVorTuer, type Krautpflanze, type Krautstandort } from '../world/hofkraut.js';
import dorf from '../../content/dorfheute.json';
import { RASENRASTER, type rasenzugaenge } from '../world/dorfrasen.js';
import { blockpflanzen } from '../world/dorfwiese.js';
import { HORST_SCHWELLE, wiesengrasTextur } from '../world/grashorst.js';
import { blendeFerne } from './Dorfpfannen.js';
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
  return mitLiegegras(m);
}

export function Hofkraut({ ort, ziel, zugaenge }: { ort: Krautstandort; ziel: React.RefObject<THREE.Object3D | null>; zugaenge?: ReturnType<typeof rasenzugaenge> }) {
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
  const lauf = useRef({ x: Infinity, z: Infinity, tueren: -1, ort: null as Krautstandort | null, pflanzen: [] as Krautpflanze[] });
  const hilfe = useMemo(() => ({ sicht: new THREE.Frustum(), pv: new THREE.Matrix4(), kugel: new THREE.Sphere(), m: new THREE.Matrix4(),
    p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(), auf: new THREE.Vector3(0, 1, 0) }), []);

  useFrame(({ camera }, dt) => {
    if (!SPIELPAUSE.an) zeit.value += dt;
    const mitte = ziel.current?.position, l = lauf.current;
    if (!mitte) return;
    // Die Haustüren melden sich erst, wenn ihre Kachel gebaut ist.
    const tueren = zugaenge?.stand ?? 0;
    if (l.ort !== ort || l.tueren !== tueren || Math.hypot(l.x - mitte.x, l.z - mitte.z) >= NEU_AB) {
      l.x = mitte.x; l.z = mitte.z; l.ort = ort; l.tueren = tueren; l.pflanzen = [];
      const weit = KRAUT_WEIT + NEU_AB, gesehen = new Set<string>();
      for (let ix = Math.floor(l.x - weit); ix <= l.x + weit; ix++) for (let iz = Math.floor(l.z - weit); iz <= l.z + weit; iz++) {
        const schluessel = ix + ',' + iz;
        gesehen.add(schluessel);
        let p = zellen.get(schluessel);
        if (p === undefined) { p = krautInZelle(ix, iz, ort); zellen.set(schluessel, p); }
        if (p && !(zugaenge && krautVorTuer(p, RASENRASTER, zugaenge.belegt))) l.pflanzen.push(p);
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

type Saumort = { ort: Krautstandort; wegkante:(x:number,z:number)=>number };

/** Erst nahe der Straße laden, die äußeren 24 m sind Vorlauf wie an der Halle. */
export function Blocksaum(ort: Saumort) {
  const [nah,setzeNah] = useState(false);
  const {mitte,radienM} = dorf.muster.blocksaum;
  const radius = Math.max(...radienM) + 85;
  useFrame(({camera})=>{
    const d = Math.hypot(camera.position.x-mitte[0],camera.position.z-mitte[1]);
    if(!nah && d<radius+24) setzeNah(true);
    if(nah && d>radius+40) setzeNah(false);
  });
  return nah ? <Blockpflanzen {...ort}/> : null;
}

/** Die hohe Schicht vor 1709 bleibt auch jenseits der bewegten Grasringe
 * stehen. Zwei Nesselvarianten aus D747, ein Netz mit D1461-Grashorsten. */
function Blockpflanzen({ ort, wegkante }: Saumort) {
  const { scene } = useGLTF(PFAD);
  const bau = useMemo(() => {
    const zeit = { value: 0 }, gruppe = new THREE.Group(), pflanzen = blockpflanzen(ort,wegkante);
    const lage = new THREE.Matrix4(), mass = new THREE.Vector3();
    const karte = new THREE.PlaneGeometry(1,1).translate(0,.5,0);
    const basis = new THREE.MeshStandardMaterial({map:wiesengrasTextur(),roughness:1});
    const gras = krautMaterial(basis,zeit), wind = gras.onBeforeCompile;
    basis.dispose();
    gras.alphaTest = HORST_SCHWELLE;
    gras.customProgramCacheKey = () => 'blocksaum-gras';
    gras.onBeforeCompile = (sh,r) => {
      wind.call(gras,sh,r);
      sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
        // Dieselben vier Karten und derselbe Mip-Rand wie im Grasteppich.
        float k = mod(floor(float(gl_InstanceID)/2.),4.);
        vMapUv = (vec2(mod(k,2.),floor(.5*k)) + .008 + .984*vec2(uv.x,1.-uv.y))*vec2(.4,.5);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        diffuseColor.rgb /= max(.002,diffuseColor.a);`);
    };
    scene.updateMatrixWorld(true);
    const netze = [0,1,2].map(art => {
      const auswahl = pflanzen.filter(p=>p.art===art);
      const quelle = art===2 ? null : scene.getObjectByName(KRAUTARTEN[art]+'_fern') as THREE.Mesh;
      const material = quelle ? krautMaterial(quelle.material as THREE.MeshStandardMaterial,zeit) : gras;
      blendeFerne(material,68,85);
      const anzahl = quelle ? 1 : 2;
      const netz = new THREE.InstancedMesh(quelle?.geometry ?? karte,material,auswahl.length*anzahl);
      let i=0;
      for(const p of auswahl) for(let j=0;j<anzahl;j++) {
        const h = p.hoehe;
        lage.makeRotationY(p.drehung+j*Math.PI/2).scale(mass.set(quelle?h:1.55*h,h,h))
          .setPosition(p.x,p.y-.025,p.z);
        if(quelle) lage.multiply(quelle.matrixWorld);
        netz.setMatrixAt(i++,lage);
      }
      netz.receiveShadow=true;
      gruppe.add(netz);
      return netz;
    });
    const grenze = new THREE.Box3().setFromObject(gruppe);
    return {gruppe,grenze,zeit,entsorge() {
      karte.dispose();
      for(const n of netze) { n.material.dispose(); n.dispose(); }
    }};
  },[ort,scene,wegkante]);
  useEffect(()=>()=>bau.entsorge(),[bau]);
  // Die Sichtgrenze folgt der Kamera auch in der Pause, der Wind nur der Spielzeit.
  useFrame(({camera})=>{ bau.gruppe.visible=bau.grenze.distanceToPoint(camera.position)<86; });
  useSpielbild((_,dt)=>{ bau.zeit.value+=dt; });
  return <primitive object={bau.gruppe}/>;
}
