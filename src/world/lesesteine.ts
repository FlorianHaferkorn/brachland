/** Gestein in Handgröße. Rundes Geschiebe bleibt am Wasser, Scherben liegen am
 * felsigen Hang, im Wald schauen meist nur die Rücken der Lesesteine heraus. */
import * as THREE from 'three';
import type { Bandsatz } from './baender.js';
import { mulberry, type PropInstanz } from './props.js';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';

export interface SaumInstanz {
  art: number;
  x: number;
  y: number;
  z: number;
  winkel: number;
  breite: number;
  hoehe: number;
  tiefe: number;
}
const ZELLE = 32;
export const saumZelle = (x: number, z: number) => Math.floor(x / ZELLE) + ',' + Math.floor(z / ZELLE);
export function lesesteine(props: readonly PropInstanz[], feld: HoehenFeld, baeche?: Bandsatz['baeche']) {
  const zellen = new Map<string, SaumInstanz[]>();
  function setze(stein: SaumInstanz) {
    const id = saumZelle(stein.x, stein.z);
    const liste = zellen.get(id);
    if (liste) liste.push(stein);
    else zellen.set(id, [stein]);
  }
  for (const p of props) {
    if (p.art !== 'findling') continue;
    const [x, , z] = p.position;
    const saat = Math.imul(Math.round(x * 11), 2654435761) ^ Math.imul(Math.round(z * 13), 1597334677);
    const zufall = mulberry(saat);
    if (zufall() > 0.39) continue;
    const biom = feld.biom(x, z);
    if (!['wasser', 'wald', 'fels', 'gebuesch'].includes(biom) && feld.nass(x, z) < 0.14) continue;
    const nass = feld.nass(x, z) > 0.25 || biom === 'wasser';
    const art = nass ? 0 : biom === 'fels' ? 1 : 2;
    const richtung = zufall() * Math.PI * 2;
    const anzahl = 3 + Math.floor(zufall() * (nass ? 14 : 7));
    for (let i = 0; i < anzahl; i++) {
      const entlang = 0.65 + zufall() ** 1.25 * (nass ? 4.6 : 2.9),
        quer = (zufall() - 0.5) * (0.64 + entlang * 0.33);
      const a = x + Math.sin(richtung) * entlang + Math.cos(richtung) * quer;
      const b = z + Math.cos(richtung) * entlang - Math.sin(richtung) * quer;
      if (feld.wasserTiefe(a, b) > 0.14) continue;
      const breite = 0.055 + zufall() ** 1.65 * (nass ? 0.23 : 0.36);
      const hoehe = breite * (art === 1 ? 0.4 + zufall() * 0.4 : 0.27 + zufall() * 0.29);
      const y = hoeheAufFlaeche(feld, a, b);
      const stein = {
        art,
        x: a,
        y: y - hoehe * (art === 2 ? 0.22 : 0.06),
        z: b,
        winkel: richtung + (zufall() - 0.5) * 3.3,
        breite,
        hoehe,
        tiefe: breite * (0.48 + 0.45 * zufall()),
      };
      setze(stein);
    }
  }
  if (baeche)
    for (const teile of baeche.values())
      for (const b of teile) {
        if (b.fall || b.v2 - b.v1 < 2 || Math.hypot(b.nx, b.nz) < 1.45) continue;
        const wurf = mulberry(Math.imul(Math.round(b.ax * 19), 2654435761) ^ Math.round(b.az * 31));
        if (wurf() > 0.23) continue;
        const dx = b.bx - b.ax,
          dz = b.bz - b.az,
          winkel = Math.atan2(dx, dz),
          seite = wurf() < 0.5 ? -1 : 1;
        const f = 0.24 + 0.52 * wurf(),
          x = b.ax + dx * f + b.nx * seite,
          z = b.az + dz * f + b.nz * seite;
        if (feld.biom(x, z) === 'moor' || feld.biom(x + 3, z) === 'moor') continue;
        for (let i = 0; i < 15; i++) {
          const entlang = (wurf() - 0.5) * 4.8,
            quer = (wurf() - 0.5) * (0.35 + 1.1 * (1 - Math.abs(entlang) / 2.4));
          const a = x + Math.sin(winkel) * entlang + Math.cos(winkel) * quer;
          const c = z + Math.cos(winkel) * entlang - Math.sin(winkel) * quer;
          const wassertiefe = feld.wasserTiefe(a, c);
          if (wassertiefe > 0.2 || (feld.trittweg?.deckung(a, c) ?? 0) > 0.2) continue;
          const groesse = 0.052 + wurf() ** 2 * 0.23,
            h = groesse * (0.31 + 0.22 * wurf());
          setze({
            art: 0,
            x: a,
            y: hoeheAufFlaeche(feld, a, c) - h * 0.14,
            z: c,
            winkel: winkel + (wurf() - 0.5) * 2.1,
            breite: groesse,
            hoehe: h,
            tiefe: groesse * (0.51 + 0.36 * wurf()),
          });
        }
      }
  return zellen;
}

function steinform(art: number) {
  const zufall = mulberry(173801 + art),
    seiten = art === 1 ? 6 : 9;
  const pos: number[] = [],
    farbe: number[] = [],
    uv: number[] = [];
  const radien = Array.from({ length: seiten }, () => 0.83 + 0.28 * zufall());
  const ringe = (
    art === 1
      ? [
          [-0.26, 0.43],
          [0.06, 1],
          [0.71, 0.82],
          [0.9, 0.39],
        ]
      : [
          [-0.35, 0.45],
          [-0.04, 0.91],
          [0.41, 1],
          [0.78, 0.74],
          [0.96, 0.29],
        ]
  ).map(([y, r]) =>
    radien.map(
      (v, k) =>
        new THREE.Vector3(
          Math.cos((k * 2 * Math.PI) / seiten) * 0.5 * r * v,
          y + (zufall() - 0.5) * (art === 1 ? 0.17 : 0.09),
          Math.sin((k * 2 * Math.PI) / seiten) * 0.5 * r * v,
        ),
    ),
  );
  function tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) {
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    const oben = Math.abs(n.y) > Math.max(Math.abs(n.x), Math.abs(n.z));
    const hell = 0.96 + zufall() * (art === 1 ? 0.1 : 0.035);
    for (const v of [a, b, c]) {
      pos.push(...v.toArray());
      uv.push((oben || Math.abs(n.z) > Math.abs(n.x) ? v.x : v.z) * 0.42, (oben ? v.z : v.y) * 0.42);
      const k = (0.61 + 0.28 * Math.max(0, v.y)) * hell;
      farbe.push(k * (art === 1 ? 1.06 : 0.98), k, k * (art === 2 ? 0.8 : 0.93));
    }
  }
  for (let k = 0; k < seiten; k++) {
    const j = (k + 1) % seiten;
    for (let h = 1; h < ringe.length; h++) {
      const a = ringe[h - 1],
        b = ringe[h];
      tri(a[k], b[k], b[j]);
      tri(a[k], b[j], a[j]);
    }
    const o = ringe[ringe.length - 1];
    tri(o[k], new THREE.Vector3(0.025, 1, 0.04), o[j]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** Nur maximal fünf mal fünf benachbarte Zellen nach einem Zellwechsel durchlaufen. */
export function baueSteinsaum(
  props: readonly PropInstanz[],
  feld: HoehenFeld,
  material: THREE.Material,
  baeche: Bandsatz['baeche'],
) {
  const zellen = lesesteine(props, feld, baeche);
  return baueInstanzsaum(zellen, [0, 1, 2].map(steinform), material, ['Ufergeschiebe', 'Bruchschutt', 'Lesesteine']);
}

export function baueInstanzsaum(zellen: ReadonlyMap<string, SaumInstanz[]>, formen: THREE.BufferGeometry[],
  material: THREE.Material, namen: string[]) {
  const maxZelle = formen.map(() => 0);
  for (const z of zellen.values()) {
    const n = formen.map(() => 0);
    for (const k of z) n[k.art]++;
    for (let a = 0; a < formen.length; a++) maxZelle[a] = Math.max(maxZelle[a], n[a]);
  }
  const gruppe = new THREE.Group(),
    hilfe = new THREE.Object3D();
  const netze = maxZelle.map((n, a) => {
    const m = new THREE.InstancedMesh(formen[a], material, Math.max(1, n * 25));
    m.count = 0;
    m.receiveShadow = true;
    m.name = namen[a];
    gruppe.add(m);
    return m;
  });
  let altX = Infinity,
    altZ = Infinity;
  return {
    gruppe,
    aktualisiere(x: number, z: number) {
      const i = Math.floor(x / ZELLE),
        j = Math.floor(z / ZELLE);
      if (i === altX && j === altZ) return;
      altX = i;
      altZ = j;
      for (const m of netze) m.count = 0;
      for (let a = i - 2; a <= i + 2; a++)
        for (let b = j - 2; b <= j + 2; b++) {
          for (const s of zellen.get(a + ',' + b) ?? []) {
            hilfe.position.set(s.x, s.y, s.z);
            hilfe.rotation.y = s.winkel;
            hilfe.scale.set(s.breite, s.hoehe, s.tiefe);
            hilfe.updateMatrix();
            const m = netze[s.art];
            m.setMatrixAt(m.count++, hilfe.matrix);
          }
        }
      for (const m of netze) {
        m.visible = m.count > 0;
        m.instanceMatrix.needsUpdate = true;
        m.computeBoundingSphere();
      }
    },
    entsorge() {
      for (const m of netze) {
        m.geometry.dispose();
        m.dispose();
      }
    },
  };
}
