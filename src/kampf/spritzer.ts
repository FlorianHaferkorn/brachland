/**
 * Spritzer (D190): sichtbare Elementwirkung beim Entladen — Tropfen bzw. Staub fliegen in Schlagrichtung
 * auseinander, ein flacher Ring läuft am Boden aus. 80 Teilchen als eine InstancedMesh, ein Ring, kein
 * Material je Teilchen; mehrere Ausbrüche teilen sich den Vorrat (älteste werden überschrieben).
 */
import { PHYSIK, PHYSIK_AKTIV } from '../engine/physik.js';
import { BACHWERTE } from '../engine/bachfein.js';
import { REGENWERTE } from '../engine/regenbild.js';
import { WATEN_AB } from '../spieler/tempo.js';
import { zufall } from '../world/pinsel.js';
import { PALETTE } from '../world/palette.js';
import * as THREE from 'three';

const ANZAHL = 80, JE_AUSBRUCH = 40, DAUER = 0.8, RING_DAUER = 0.6;
export const SPRITZER_FARBE = { wasser: '#7fd4ff', stein: '#a39a86' } as const;

function tropfennetz(radius: number) {
  const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false });
  const tropfen = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(radius, 0), mat, ANZAHL);
  tropfen.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  tropfen.frustumCulled = false;
  return tropfen;
}

export function baueSpritzer() {
  const gruppe = new THREE.Group();
  gruppe.name = 'spritzer';
  const tropfen = tropfennetz(.08), mat = tropfen.material;
  gruppe.add(tropfen);
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 32), ringMat);
  ring.rotation.x = -Math.PI / 2; ring.visible = false;
  gruppe.add(ring);
  const pos = new Float32Array(ANZAHL * 3), vel = new Float32Array(ANZAHL * 3), alter = new Float32Array(ANZAHL).fill(99);
  let naechster = 0, ringAlter = 99;
  const m = new THREE.Matrix4(), s = new THREE.Vector3(), q = new THREE.Quaternion(), p = new THREE.Vector3();
  for (let i = 0; i < ANZAHL; i++) { m.makeScale(0, 0, 0); tropfen.setMatrixAt(i, m); }

  return {
    gruppe,
    /** Ausbruch am Punkt, `rx/rz` Schlagrichtung (normiert). */
    ausloesen(x: number, y: number, z: number, rx: number, rz: number, farbe: string) {
      mat.color.set(farbe); ringMat.color.set(farbe);
      for (let k = 0; k < JE_AUSBRUCH; k++) {
        const i = naechster; naechster = (naechster + 1) % ANZAHL;
        const w = (Math.random() - 0.5) * 2.2, tempo = 2.5 + Math.random() * 3.5;
        const dx = rx * Math.cos(w) - rz * Math.sin(w), dz = rx * Math.sin(w) + rz * Math.cos(w);
        pos.set([x, y + Math.random() * 0.6, z], i * 3);
        vel.set([dx * tempo, 1.5 + Math.random() * 3, dz * tempo], i * 3);
        alter[i] = 0;
      }
      ring.position.set(x, y - 0.9, z); ringAlter = 0; ring.visible = true;
    },
    schritt(dt: number) {
      for (let i = 0; i < ANZAHL; i++) {
        if (alter[i] >= DAUER) continue;
        alter[i] += dt;
        if (PHYSIK_AKTIV) {
          // Exakte Wurfparabel trotz wechselnder Schrittweite (neues v folgt unten).
          pos[i * 3 + 1] += .5 * PHYSIK.schwerkraft * dt * dt;
          vel[i * 3 + 1] -= PHYSIK.schwerkraft * dt;
        } else vel[i * 3 + 1] -= 9.8 * dt;
        for (let a = 0; a < 3; a++) pos[i * 3 + a] += vel[i * 3 + a] * dt;
        const g = alter[i] < DAUER ? 1 - alter[i] / DAUER : 0;
        p.fromArray(pos, i * 3); s.setScalar(g);
        m.compose(p, q, s); tropfen.setMatrixAt(i, m);
      }
      tropfen.instanceMatrix.needsUpdate = true;
      mat.opacity = 0.85;
      if (ringAlter < RING_DAUER) {
        ringAlter += dt;
        const t = ringAlter / RING_DAUER;
        ring.scale.setScalar(0.4 + 2.2 * t); ringMat.opacity = 0.6 * (1 - t);
      } else ring.visible = false;
    },
  };
}

/** D1831. Stichprobe wie Regenfall D1666 (höchstens drei je Aufprall).
 * Ein tieferer, schnellerer Tritt verdrängt mehr Wasser. Keine Volumensimulation. */
export function tropfenzahl(tiefe: number, anteil: number) {
  if (tiefe <= 0 || tiefe > WATEN_AB) return 0;
  return 1 + Math.round(2 * anteil * tiefe / WATEN_AB);
}

/** Grundtöne aus bandmaterial.ts (wasserlauf.w), Pfütze aus torfstadelmaterial.ts.
 * Der Tropfen übernimmt die Wasserfarbe, nicht die Spiegelung des Himmels. */
export function wasserfarbe(kennung: number, tiefe: number, torf: boolean) {
  const c = new THREE.Color(PALETTE.wasser.durchsicht);
  if (torf) return c.setRGB(.0075,.0055,.0036);
  if (kennung > 3.5) return c; // Wildbach.tsx, Gischt
  if (kennung >= 1.5) return c.setRGB(.043,.026,.014);
  if (kennung < -.5) {
    c.setRGB(.069,.065,.044).lerp(new THREE.Color(.014,.045,.041), THREE.MathUtils.smoothstep(tiefe,.07,.82));
    return c.lerp(new THREE.Color(.078,.098,.084), THREE.MathUtils.clamp(-1-kennung,0,1) * THREE.MathUtils.smoothstep(tiefe,0,.26));
  }
  return c.lerp(c.clone().multiply(new THREE.Color(1.65,.83,.50)), Math.max(0, Math.min(1, kennung)));
}

export function baueTrittspritzer(saat: number) {
  const netz = tropfennetz(1), m = new THREE.Matrix4(), wurf = zufall(saat);
  const [klein, gross] = BACHWERTE.fein.gischtMm;
  netz.visible = false;
  netz.count = 0;
  netz.material.opacity = .85;
  netz.renderOrder = 2;
  const bahnen = Array.from({ length: ANZAHL }, () => ({
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, r: 0, farbe: new THREE.Color(),
  }));
  function schritt(dt: number) {
    let n = 0;
    for (let i = 0; i < netz.count; i++) {
      const b = bahnen[i], t = b.t += dt;
      const hub = t * (b.vy - .5 * PHYSIK.schwerkraft * t);
      if (hub <= 0 && t > 0) continue;
      bahnen[i] = bahnen[n]; bahnen[n] = b;
      m.makeScale(b.r, b.r, b.r).setPosition(b.x + b.vx*t, b.y + hub, b.z + b.vz*t);
      netz.setMatrixAt(n, m);
      if (i !== n || dt === 0) netz.setColorAt(n, b.farbe);
      n++;
    }
    if ((dt === 0 || n !== netz.count) && netz.instanceColor) netz.instanceColor.needsUpdate = true;
    netz.count = n;
    netz.visible = n > 0;
    if (n) netz.instanceMatrix.needsUpdate = true;
  }
  return {
    netz, schritt,
    tritt(x: number, y: number, z: number, tiefe: number, anteil: number, kennung: number,
      torf: boolean, strom?: readonly [number, number]) {
      const zahl = tropfenzahl(tiefe, anteil);
      if (!zahl) return;
      const farbe = wasserfarbe(kennung, tiefe, torf), winkel = wurf() * 2 * Math.PI;
      for (let i = 0; i < zahl && netz.count < ANZAHL; i++) {
        const b = bahnen[netz.count++];
        b.x = x; b.y = y; b.z = z; b.t = 0; b.farbe.copy(farbe);
        // Winkel und Verhältnis der Komponenten aus Regenfall.tsx, Durchmesser aus D1705.
        const phi = winkel + (i + .4 * wurf()) * (2*Math.PI/zahl);
        b.vy = REGENWERTE.fall.spritzerMs * (.5 + .5 * wurf());
        const quer = (.28 + .54 * wurf()) * b.vy;
        b.vx = quer * Math.cos(phi) + (strom?.[0] ?? 0);
        b.vz = quer * Math.sin(phi) + (strom?.[1] ?? 0);
        b.r = (klein + wurf() * (gross - klein)) / 2000;
      }
      schritt(0);
    },
    entsorge() { netz.dispose(); netz.material.dispose(); netz.geometry.dispose(); },
  };
}
