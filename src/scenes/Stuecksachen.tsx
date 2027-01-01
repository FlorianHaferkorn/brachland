/**
 * BRACHLAND — Was im Stück „Der Eimer“ in der Welt liegt (D756)
 *
 * Der große Eimer am Becken, die drei Hasen vor der Mulde und die Spuren im Schlamm. Die Lage kommt aus den
 * Fundstellen in `content/stueck/der-eimer.json`; gezeichnet wird nur mit `?stueck=1`.
 */
import { UNTERGRUND_AN } from '../spiel/fussspuren.js';
import { useGLTF } from '@react-three/drei';
import { useContext, useEffect, useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ladeBild } from '../world/bildspeicher.js';
import { hoeheAufFlaeche, type HoehenFeld } from '../world/lod.js';
import { legeSteg, stegTeile, steingrau } from '../world/bachsteg.js';
import { Spurkontext, useSpurauflage } from './Fussspuren.js';
import { mitSpurrelief } from '../world/spurnetz.js';
import SPUREN from '../../content/fussspuren.json';
import { indiziere, trittflaeche, trittnetz } from '../world/trittflaeche.js';
import { baueEimer } from './Wassereimer.js';

/** Diese Fundstellen zeigen die Sache selbst, keine Fundsäule. */
export const STUECKSACHEN: ReadonlySet<string> = new Set(['eimer-am-becken', 'hasen-vor-der-mulde', 'zwei-spuren-im-schlamm']);

type Fundort = { id: string; position: readonly [number, number, number] };
/** Der große Eimer fasst rund 25 Liter und ist 39 cm hoch. Ein Schneehase misst 55 cm. */
const EIMER_MASS = 1.35, HASE_LANG = .55;

/** Flacher Abdruck aus Ellipsen [quer, längs, Halbbreite, Halblänge]; Laufrichtung ist +z. */
const abdruck = (teile: readonly (readonly number[])[]) => mergeGeometries(teile.map(([x, z, b, l]) =>
  new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2).scale(b, 1, l).translate(x, 0, z)))!;
const PFOTE = SPUREN.pfote;
const SCHUH = [[0, .055, .042, .075], [0, -.085, .032, .04]];

export function Stuecksachen({ feld, orte }: { feld: HoehenFeld; orte: readonly Fundort[] }) {
  const { scene: hase } = useGLTF('/creatures/firnhase.glb');
  const mitSpuren = useContext(Spurkontext)?.uniformen;
  const { gruppe, entsorge, probe } = useMemo(() => {
    let probe;
    const gruppe = new THREE.Group(), weg: { dispose(): void }[] = [];
    const boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
    const lot = (x: number, z: number, aus = new THREE.Vector3()) =>
      aus.set(boden(x - .3, z) - boden(x + .3, z), .6, boden(x, z - .3) - boden(x, z + .3)).normalize();
    const finde = (id: string) => { const p = orte.find(o => o.id === id)?.position; return p && { x: p[0], z: p[2] }; };
    const am = finde('eimer-am-becken');
    if (am) {
      const bau = baueEimer(), [e] = bau.eimer;
      e.position.set(am.x, boden(am.x, am.z), am.z);
      e.scale.setScalar(EIMER_MASS);
      e.rotation.y = .7;
      gruppe.add(e);
      weg.push({ dispose: bau.entsorge });
    }
    const reihe = finde('hasen-vor-der-mulde');
    if (reihe) {
      hase.updateMatrixWorld(true);
      const kiste = new THREE.Box3().setFromObject(hase), lang = HASE_LANG / (kiste.max.z - kiste.min.z), dick = kiste.max.x;
      const auf = new THREE.Vector3(), q = new THREE.Quaternion(), liegt = new THREE.Quaternion();
      for (let i = 0; i < 3; i++) {
        const tier = hase.clone(true), x = reihe.x + (i - 1) * .95, z = reihe.z + (i - 1) * .12;
        // Auf der Seite, alle in dieselbe Richtung, leicht verschieden gedreht.
        liegt.setFromEuler(new THREE.Euler(0, .15 * (i - 1), Math.PI / 2, 'YXZ'));
        q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lot(x, z, auf)).multiply(liegt);
        tier.quaternion.copy(q);
        tier.scale.setScalar(lang);
        tier.position.set(x, boden(x, z), z).addScaledVector(auf, dick * lang * .8);
        tier.traverse(o => { if (o instanceof THREE.Mesh) { o.castShadow = true; o.receiveShadow = true; } });
        gruppe.add(tier);
      }
    }
    const spur = finde('zwei-spuren-im-schlamm');
    if (spur) {
      // Schlammfleck auf dem Gelände, zum Rand hin durchscheinend; ohne ihn lägen die Abdrücke im Gras.
      const ringe = 9, n = 40;
      const ort: number[] = [], farbe: number[] = [], index: number[] = [];
      for (let r = 0; r <= ringe; r++) for (let k = 0; k < n; k++) {
        const w = k / n * 2 * Math.PI, rand = 1 + .16 * Math.sin(3 * w + 1) + .1 * Math.sin(5 * w + 2.4) + .05 * Math.sin(11 * w);
        const x = spur.x + Math.cos(w) * r / ringe * 3.3 * rand, z = spur.z + Math.sin(w) * r / ringe * 2.5 * rand;
        const hell = .8 + .2 * Math.sin(x * 5.1 + 2 * Math.sin(z * 3.7)) * Math.sin(z * 4.3 + x);
        ort.push(x, boden(x, z) + .012, z);
        farbe.push(.17 * hell, .115 * hell, .07 * hell, Math.min(1, (1 - r / ringe) * 3.2));
        if (r < ringe) { const a = r * n + k, b = r * n + (k + 1) % n; index.push(a, b, a + n, b, b + n, a + n); }
      }
      const schlamm = new THREE.BufferGeometry();
      schlamm.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3));
      schlamm.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 4));
      schlamm.setIndex(index);
      schlamm.computeVertexNormals();
      if (mitSpuren || UNTERGRUND_AN) {
        const lot = indiziere(schlamm);
        probe = (x: number, z: number) => {
          const y = lot(x, z, -Infinity);
          return Number.isFinite(y) ? { y, nass: 0, wasser: 0, art: 'schlamm' as const } : undefined;
        };
      }
      const matsch = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, transparent: true, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      if (mitSpuren) mitSpurrelief(matsch, mitSpuren, false);
      const lache = new THREE.Mesh(schlamm, matsch);
      lache.receiveShadow = true;
      lache.renderOrder = 1;
      gruppe.add(lache);
      weg.push(schlamm, matsch);
      const nass = new THREE.MeshStandardMaterial({ color: '#0b0805', roughness: .95, transparent: true, opacity: .82, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      const m = new THREE.Matrix4(), auf = new THREE.Vector3(), q = new THREE.Quaternion(), dreh = new THREE.Quaternion(), eins = new THREE.Vector3(1, 1, 1);
      const lege = (g: THREE.BufferGeometry, lagen: readonly (readonly [number, number, number])[]) => {
        const netz = new THREE.InstancedMesh(g, nass, lagen.length);
        lagen.forEach(([x, z, gier], i) => {
          q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lot(x, z, auf)).multiply(dreh.setFromAxisAngle(new THREE.Vector3(0, 1, 0), gier));
          netz.setMatrixAt(i, m.compose(new THREE.Vector3(x, boden(x, z), z).addScaledVector(auf, .008), q, eins));
        });
        netz.receiveShadow = true;
        netz.renderOrder = 2;
        gruppe.add(netz);
        weg.push(g, netz);
      };
      /** Schrittfolge entlang einer Richtung: `mass` Meter Abstand, `breit` Meter Spurbreite. */
      const folge = (gier: number, zahl: number, mass: number, breit: number) => Array.from({ length: zahl }, (_, i) => {
        const l = (i - (zahl - 1) / 2) * mass, b = (i % 2 ? 1 : -1) * breit / 2;
        return [spur.x + Math.sin(gier) * l + Math.cos(gier) * b, spur.z + Math.cos(gier) * l - Math.sin(gier) * b, gier] as const;
      });
      lege(abdruck(PFOTE), folge(1.15, 15, .42, .14));
      lege(abdruck(SCHUH), folge(-.35, 9, .62, .2));
      const c = Math.cos(-.35), s = Math.sin(-.35), ring = new THREE.RingGeometry(.115, .145, 22).rotateX(-Math.PI / 2);
      lege(ring, [[spur.x + s * .9 + c * .4, spur.z + c * .9 - s * .4, 0], [spur.x + s * .86 - c * .4, spur.z + c * .86 + s * .4, 0]]);
      weg.push(nass);
    }
    return { gruppe, probe, entsorge: () => { for (const w of weg) w.dispose(); } };
  }, [feld, orte, hase, mitSpuren]);
  useSpurauflage(probe);
  useEffect(() => entsorge, [entsorge]);
  return <primitive object={gruppe} />;
}

/** Die Trittfläche ist unabhängig von Fundstellen und vom Laden der Hasen. */
export function Bachsteg({ feld }: { feld: HoehenFeld }) {
  const { gruppe, tritt, entsorge } = useMemo(() => {
    const gruppe = new THREE.Group(), weg: { dispose(): void }[] = [];
    const tritt: THREE.BufferGeometry[] = [];
    const stoff = (name: string, farbe: string, relief: number) => {
      const [map, normalMap] = ['farbe', 'normal'].map(art => {
        const t = ladeBild(`/material/${name}-${art}.webp`);
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
        if (art === 'farbe') t.colorSpace = THREE.SRGBColorSpace;
        weg.push(t);
        return t;
      });
      const m = new THREE.MeshStandardMaterial({ map, normalMap, color: farbe, vertexColors: true, roughness: .9 });
      m.normalScale.setScalar(relief);
      weg.push(m);
      return m;
    };
    const holz = stoff('moderholz', '#e2d3bd', .45), stein = steingrau(stoff('fels', '#c8c2b5', 1));
    const lege = (g: THREE.BufferGeometry, m: THREE.Material, lage: THREE.Matrix4) => {
      const netz = new THREE.Mesh(g, m);
      netz.matrixAutoUpdate = false; netz.matrix.copy(lage);
      netz.castShadow = netz.receiveShadow = true;
      gruppe.add(netz); weg.push(g);
      const flaeche = trittnetz(g, lage);
      if (UNTERGRUND_AN) flaeche.userData.holz = m === holz;
      tritt.push(flaeche); weg.push(flaeche);
    };
    for (const teil of stegTeile((x, z) => hoeheAufFlaeche(feld, x, z))) {
      lege(teil.netz, teil.holz ? holz : stein, teil.lage);
    }
    return { gruppe, tritt, entsorge: () => { for (const w of weg) w.dispose(); } };
  }, [feld]);
  // Füße, Wolf und Eimer stehen auf den Bohlen, nicht im Bach.
  useLayoutEffect(() => {
    if (!tritt.length) return;
    const ab = trittflaeche(feld).anmelden(tritt, true,
      UNTERGRUND_AN ? g => g.userData.holz ? 'holz' : 'stein' : undefined), hebeAuf = legeSteg(feld);
    return () => { ab(); hebeAuf(); };
  }, [tritt, feld]);
  useEffect(() => entsorge, [entsorge]);
  return <primitive object={gruppe} />;
}
