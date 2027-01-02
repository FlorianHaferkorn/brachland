/** D1859 · Zeichnet den Hausfuß (`world/hausfuss.ts`): ein Bettnetz, Randsteine und Platten, lose Steine nur in der Nähe. Drei Zeichenaufrufe. */
import * as THREE from 'three';
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Dorfgruppe } from '../world/dorfteil.js';
import { HAUSFUSS, steineImFeld, type Hausfuss as Plan } from '../world/hausfuss.js';
import { fuelleFussmaske } from '../world/fussmaske.js';
import { ladeBild } from '../world/bildspeicher.js';
import { mulberry } from '../world/wandschaden.js';
import { blendeFerne } from './Dorfpfannen.js';

type Quelle = React.RefObject<{ je: Map<string, Dorfgruppe[]>; stand: number }>;
type Licht = (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial;
const FELDER = 3200, STEINE = 2400, KORN = 5200, [VON, BIS] = HAUSFUSS.sichtM;

/** Abgerundeter Stein mit 20 Flächen, leicht verbeult. Durchmesser eins. */
function steinform() {
  const g = new THREE.IcosahedronGeometry(.5, 0), p = g.getAttribute('position'), w = mulberry(1859), hub = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(3)).join();
    const f = hub.get(k) ?? .86 + .3 * w(); hub.set(k, f);
    p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f);
  }
  // Weiche Normalen vom Mittelpunkt, sonst glitzern kleine Steine wie Splitter.
  const n = g.getAttribute('normal'), v = new THREE.Vector3(), flach = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { flach.fromBufferAttribute(n, i); v.fromBufferAttribute(p, i).normalize().lerp(flach, .35).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}

export function hausfusssatz(licht: Licht) {
  // Bett: der vorhandene Kiesscan, mit Erde und Feinem zugesetzt.
  const bett = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  bett.visible = false;
  const karte = ladeBild('/material/hof-kies-farbe.webp?hausfuss=1', () => { bett.visible = true; }), normal = ladeBild('/material/hof-kies-normal.webp?hausfuss=1');
  for (const t of [karte, normal]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; }
  karte.colorSpace = THREE.SRGBColorSpace;
  bett.map = karte; bett.normalMap = normal;
  bett.customProgramCacheKey = () => 'hausfuss-bett';
  bett.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute float erde; varying float vErde;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vErde = erde;');
    sh.fragmentShader = 'varying float vErde;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float korn = dot(diffuseColor.rgb, vec3(.2126,.7152,.0722));
      float fleck = dot(texture2D(map, vMapUv * .13 + .31).rgb, vec3(.333));
      // Feines liegt zuerst zwischen den Steinen, die hellen Kuppen bleiben am längsten frei.
      float zu = smoothstep(-.15, .15, vErde - .36 + (fleck - .381) * 1.4 - (korn - .381) * 1.2);
      diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(korn), .35) * vec3(.47,.445,.40), vec3(.088,.068,.045) * (.75 + .9 * korn), zu);`);
  };
  blendeFerne(bett, VON, BIS); licht(bett);
  const ort = new THREE.BufferAttribute(new Float32Array(FELDER * 18), 3), uv = new THREE.BufferAttribute(new Float32Array(FELDER * 12), 2);
  const erde = new THREE.BufferAttribute(new Float32Array(FELDER * 6), 1), ton = new THREE.BufferAttribute(new Float32Array(FELDER * 18), 3), lot = new THREE.BufferAttribute(new Float32Array(FELDER * 18), 3);
  const index = new Uint32Array(FELDER * 12);
  for (let f = 0; f < FELDER; f++) for (let r = 0; r < 2; r++) index.set([0, 3, 1, 1, 3, 4].map(i => f * 6 + i + r), f * 12 + r * 6);
  const g = new THREE.BufferGeometry().setAttribute('position', ort).setAttribute('uv', uv).setAttribute('erde', erde).setAttribute('color', ton).setAttribute('normal', lot).setIndex(new THREE.BufferAttribute(index, 1));
  const bettnetz = new THREE.Mesh(g, bett); bettnetz.name = 'Spritzschutz';
  const stein = new THREE.MeshStandardMaterial({ roughness: .94, map: karte }); stein.visible = false;
  blendeFerne(stein, VON, BIS); licht(stein);
  const steinnetz = new THREE.InstancedMesh(new THREE.BoxGeometry(), stein, STEINE); steinnetz.name = 'Randsteine';
  const kornstoff = new THREE.MeshStandardMaterial({ roughness: .92 });
  kornstoff.customProgramCacheKey = () => 'hausfuss-korn';
  kornstoff.onBeforeCompile = sh => {
    // Kleine Steine schrumpfen ins Bett, bevor sie aus der Auswahl fallen. Große Pflastersteine halten weiter.
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 steinort = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz;
      float gross = step(.1, length(instanceMatrix[0].xyz));
      transformed *= 1. - smoothstep(mix(${HAUSFUSS.steine.sichtM[0].toFixed(1)}, ${HAUSFUSS.steine.pflasterSichtM[0].toFixed(1)}, gross), mix(${HAUSFUSS.steine.sichtM[1].toFixed(1)}, ${HAUSFUSS.steine.pflasterSichtM[1].toFixed(1)}, gross), distance(steinort, cameraPosition));`);
  };
  licht(kornstoff);
  const kornnetz = new THREE.InstancedMesh(steinform(), kornstoff, KORN); kornnetz.name = 'Kies und Traufpflaster';
  const netze = [bettnetz, steinnetz, kornnetz];
  for (const n of netze) { n.frustumCulled = false; n.receiveShadow = true; n.visible = false; }
  const c = new THREE.Color(), m = new THREE.Matrix4(), dreh = new THREE.Quaternion(), e = new THREE.Euler(), pos = new THREE.Vector3(), mass = new THREE.Vector3();
  const maskenort = new THREE.Vector3(Infinity, 0, 0), zuletzt = new THREE.Vector3(Infinity, 0, 0), kornort = new THREE.Vector3(Infinity, 0, 0);
  let stand = -1, nah: { x: number; z: number; radius: number; plan: Plan }[] = [];

  function fuelle(kamera: THREE.Vector3) {
    let f = 0, s = 0;
    for (const { plan } of nah) {
      // Ganze Häuser oder keins, damit kein halber Streifen stehen bleibt.
      if (f + plan.felder.length > FELDER || s + plan.steine.length > STEINE) break;
      const grund = plan.art === 'kies' ? 0 : .55;
      for (const feld of plan.felder) {
        const neigX = feld.von[2], innen = feld.von[0], dx = neigX[0] - innen[0], dz = neigX[2] - innen[2], dy = (neigX[1] - innen[1]) / (dx * dx + dz * dz || 1);
        for (let i = 0; i < 6; i++) {
          const q = i < 3 ? feld.von[i] : feld.bis[i - 3], n = f * 6 + i, r = i % 3;
          ort.setXYZ(n, q[0], q[1], q[2]);
          uv.setXY(n, feld.u[i < 3 ? 0 : 1] / 2, r * .105);
          // An der Wand sammelt sich Laub und Feines, außen wächst Erde vom Garten herein.
          erde.setX(n, grund + feld.erde[i < 3 ? 0 : 1] * (r === 1 ? .7 : 1.15));
          const hell = r === 0 ? .66 : r === 1 ? .95 : .88;
          ton.setXYZ(n, hell, hell, hell); lot.setXYZ(n, -dx * dy, 1, -dz * dy);
        }
        f++;
      }
      for (const t of plan.steine) {
        m.set(t.x[0], t.y[0], t.z[0], t.ort[0], t.x[1], t.y[1], t.z[1], t.ort[1], t.x[2], t.y[2], t.z[2], t.ort[2], 0, 0, 0, 1);
        if (m.determinant() < 0) for (let i = 0; i < 3; i++) m.elements[i] *= -1;
        steinnetz.setMatrixAt(s, m); steinnetz.setColorAt(s++, c.set('#c9c4b6').multiplyScalar(t.ton));
      }
    }
    g.setDrawRange(0, f * 12); bettnetz.visible = f > 0;
    for (const a of [ort, uv, erde, ton, lot]) { a.clearUpdateRanges(); a.addUpdateRange(0, f * 6 * a.itemSize); a.needsUpdate = true; }
    steinnetz.count = s; steinnetz.visible = s > 0;
    for (const a of [steinnetz.instanceMatrix, steinnetz.instanceColor]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, s * a.itemSize); a.needsUpdate = true; }
    zuletzt.copy(kamera);
  }
  function streue(kamera: THREE.Vector3) {
    let k = 0; const { sichtM, pflasterSichtM } = HAUSFUSS.steine;
    for (const h of nah) {
      const weit = (h.plan.art === 'kies' ? sichtM : pflasterSichtM)[1] + 1.2;
      if (h.plan.art === 'platten' || Math.hypot(h.x - kamera.x, h.z - kamera.z) - h.radius > weit + 1) continue;
      for (const feld of h.plan.felder) {
        const q = feld.von[1]; if (Math.hypot(q[0] - kamera.x, q[1] - kamera.y, q[2] - kamera.z) > weit) continue;
        steineImFeld(feld, h.plan.art, (x, y, z, g3, dr, hell) => {
          if (k >= KORN) return;
          m.compose(pos.set(x, y, z), dreh.setFromEuler(e.set(0, dr, 0)), mass.set(...g3));
          kornnetz.setMatrixAt(k, m);
          // Kalk, Gneis und Quarz aus dem Flusskies: graue, gelbliche und wenige rötliche Steine.
          const art = (k * 7919) % 11; c.set(art < 6 ? '#8f8a7f' : art < 9 ? '#9c8f76' : '#806a5b').multiplyScalar(hell * .8); kornnetz.setColorAt(k++, c);
        });
      }
    }
    kornnetz.count = k; kornnetz.visible = k > 0;
    for (const a of [kornnetz.instanceMatrix, kornnetz.instanceColor]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, k * a.itemSize); a.needsUpdate = true; }
    kornort.copy(kamera);
  }
  function aktualisiere(q: Quelle['current'], kamera: THREE.Vector3) {
    stein.visible = bett.visible;
    const neu = q.stand !== stand;
    if (neu || Math.hypot(maskenort.x - kamera.x, maskenort.z - kamera.z) > 6) {
      maskenort.copy(kamera);
      fuelleFussmaske([...q.je.values()].flat().filter(h => (h.hausfuss || h.grasfrei) && Math.hypot(h.x - kamera.x, h.z - kamera.z) - (h.radius ?? 0) < 46), kamera.x, kamera.z);
    }
    if (neu || zuletzt.distanceToSquared(kamera) > 36) {
      stand = q.stand;
      const alt = nah; nah = [];
      for (const gruppen of q.je.values()) for (const h of gruppen) if (h.hausfuss) {
        const radius = h.radius ?? 0; if (Math.hypot(h.x - kamera.x, h.z - kamera.z) - radius < BIS + 7) nah.push({ x: h.x, z: h.z, radius, plan: h.hausfuss });
      }
      const d = (h: { x: number; z: number; radius: number }) => Math.hypot(h.x - kamera.x, h.z - kamera.z) - h.radius;
      nah.sort((a, b) => d(a) - d(b) || a.x - b.x || a.z - b.z);
      if (alt.length === nah.length && nah.every((h, i) => h.plan === alt[i].plan)) zuletzt.copy(kamera); else { fuelle(kamera); kornort.set(Infinity, 0, 0); }
    }
    if (kornort.distanceToSquared(kamera) > 1) streue(kamera);
  }
  function freigeben() {
    karte.dispose(); normal.dispose(); steinnetz.dispose(); kornnetz.dispose();
    for (const n of netze) { n.geometry.dispose(); (n.material as THREE.Material).dispose(); }
  }
  return { netze, aktualisiere, freigeben };
}

export function Hausfuss({ quelle, licht }: { quelle: Quelle; licht: Licht }) {
  const s = useMemo(() => hausfusssatz(licht), [licht]);
  useEffect(() => s.freigeben, [s]);
  useFrame(({ camera }) => s.aktualisiere(quelle.current, camera.position));
  return <>{s.netze.map(n => <primitive key={n.uuid} object={n} />)}</>;
}
