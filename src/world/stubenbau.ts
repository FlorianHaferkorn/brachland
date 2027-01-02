/** D1646–D1655. Ein Satz Werkstoffe je offenem Raum. Maße in m, y nach oben.
 * Die Geometrie bleibt bis zum Zusammenlegen einzeln prüfbar. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry } from './wandschaden.js';

export function stoff(farbe: number, rau = .8, metall = 0) {
  return new THREE.MeshStandardMaterial({ color: farbe, roughness: rau, metalness: metall });
}

/** Kette und Schuss wechseln an jeder zweiten Kreuzung die Oberseite. */
function gewebe() {
  const feld = new Uint8Array(128 * 128 * 4);
  const zufall = mulberry(1651);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const quer = ((x >> 2) + (y >> 2)) % 2;
    const wert = 155 + 65 * Math.sin(Math.PI * (((quer ? x : y) % 4) + .5) / 4) + 35 * zufall();
    feld.set([wert, wert, wert, 255], (y * 128 + x) * 4);
  }
  const karte = new THREE.DataTexture(feld, 128, 128);
  karte.wrapS = karte.wrapT = THREE.RepeatWrapping;
  karte.generateMipmaps = true;
  karte.minFilter = THREE.LinearMipmapLinearFilter;
  karte.magFilter = THREE.LinearFilter;
  karte.repeat.set(10, 10);
  karte.needsUpdate = true;
  return karte;
}

/** Lässt das Spiel ein Bild zeichnen, bevor der Bau weitergeht. Ohne Browser gleich weiter. */
export const naechstesBild = () => typeof requestAnimationFrame !== 'function' ? Promise.resolve() : new Promise<void>(ok => { const uhr = setTimeout(ok, 100); requestAnimationFrame(() => { clearTimeout(uhr); setTimeout(ok, 0); }); });
/** Rechenzeit am Stück in ms. Vor der Tür läuft das Spiel weiter, dort sind es wenige; wer schon eingetreten ist, wartet auf den Raum. Setzung nach dem Ziel „kein Bild über 50 ms“. */
export const HAPPEN = { vorDerTuer: 6, drinnen: 60 };
let happen = HAPPEN.drinnen;
/** Meldet, ob draußen weitergespielt wird. Liefert das Zurückstellen. */
export function bautNebenher(ja: boolean) { happen = ja ? HAPPEN.vorDerTuer : HAPPEN.drinnen; return () => { happen = HAPPEN.drinnen; }; }
/** Führt eine lange Rechnung in Häppchen aus und lässt dazwischen ein Bild zeichnen. `merke` bekommt jeden Zwischenstand, damit ein Abbruch ihn wegräumen kann. `undefined`: abgebrochen. */
export async function inHaeppchen<Z, T>(schritte: Generator<Z, T>, abbruch: AbortSignal, merke?: (zwischen: Z) => void): Promise<T | undefined> {
  for (let r, ab = performance.now(); ;) {
    r = schritte.next(); if (r.done) return r.value;
    merke?.(r.value);
    if (performance.now() - ab < happen) continue;
    await naechstesBild(); if (abbruch.aborted) return undefined;
    ab = performance.now();
  }
}
/** Dieselbe Rechnung ohne Pause. */
export function amStueck<T>(schritte: Generator<unknown, T>): T { for (;;) { const r = schritte.next(); if (r.done) return r.value; } }
export class Stubenbau {
  readonly gruppe = new THREE.Group();
  /** Lange Rechnungen, die `ladeEinrichtung` in Schritten nachholt. */
  readonly nachher: Generator<void>[] = [];
  readonly zufall: () => number;
  readonly holz = stoff(0xb5906b, .62);
  readonly putz = stoff(0xb6aea1);
  readonly torf = stoff(0xa18573, 1);
  readonly eisen = stoff(0x746e64, .43, .56);
  readonly messing = stoff(0xb29259, .38, .55);
  readonly leder = stoff(0xc39570);
  readonly stoff = stoff(0xb7ac94);
  readonly glas = new THREE.MeshStandardMaterial({
    color: 0xc3d1cc, roughness: .18, transparent: true, opacity: .14, depthWrite: false,
  });

  constructor(saat: number) {
    this.zufall = mulberry(saat);
    this.stoff.map = gewebe();
  }

  teil(material: THREE.Material, geometrie: THREE.BufferGeometry, x: number, y: number, z: number) {
    const netz = new THREE.Mesh(geometrie, material);
    netz.position.set(x, y, z);
    netz.castShadow = !material.transparent;
    netz.receiveShadow = true;
    this.gruppe.add(netz);
    return netz;
  }

  /** Kästen ohne gebrochene Kanten, 12 statt 108 Dreiecke: für Stücke, deren Kante im Bild unter einem Punkt breit ist. */
  grob = false;
  kasten(material: THREE.Material, x: number, y: number, z: number, breite: number, hoehe: number, tiefe: number,
    rundung = 0, farbe = 0xffffff) {
    const g = rundung && !this.grob ? new RoundedBoxGeometry(breite, hoehe, tiefe, 1, rundung) : new THREE.BoxGeometry(breite, hoehe, tiefe);
    if (material === this.holz || material === this.putz) {
      // Die Faser der Dorfkarte läuft in v-Richtung. Stirn- und Längsseiten in Metern abwickeln.
      const { uv, position: p } = g.attributes;
      const versatz = this.zufall();
      for (let i = 0; i < p.count; i++) {
        const a = p.getX(i), b = p.getY(i), c = p.getZ(i);
        if (material === this.putz) uv.setXY(i, a + c, b);
        else if (breite >= hoehe && breite >= tiefe) uv.setXY(i, b + c + versatz, a);
        else if (tiefe > hoehe) uv.setXY(i, a + b + versatz, c);
        else uv.setXY(i, a + c + versatz, b);
      }
    }
    const netz = this.teil(material, g, x, y, z);
    if (material.vertexColors) {
      // Provisorische Auflagen entstehen erst nach dem Zusammenfassen.
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(3 * g.attributes.position.count).fill(1), 3));
    }
    netz.userData.ton = farbe;
    return netz;
  }

  walze(material: THREE.Material, x: number, y: number, z: number, oben: number, unten: number, hoehe: number, n = 20) {
    return this.teil(material, new THREE.CylinderGeometry(oben, unten, hoehe, n), x, y, z);
  }

  /** Ein Zug je opakem Werkstoff. Keine Änderung der Materialien von Instanzen. */
  buendeln() { amStueck(this.buendelschritte()); }
  /** Dasselbe in Schritten. Bis zum Ende fehlen Teile, die Gruppe darf so lange nicht zu sehen sein. */
  *buendelschritte(): Generator<void> {
    let zahl = 0;
    const sammeln = new Map<THREE.Material, THREE.BufferGeometry[]>();
    for (const netz of [...this.gruppe.children]) {
      if (!(netz instanceof THREE.Mesh) || netz instanceof THREE.InstancedMesh || Array.isArray(netz.material)
        || netz.material.transparent || !netz.castShadow || netz.children.length) continue;
      const mat = netz.material as THREE.Material;
      const g = netz.geometry.index ? netz.geometry.toNonIndexed() : netz.geometry.clone();
      netz.updateMatrix();
      g.applyMatrix4(netz.matrix);
      const n = g.attributes.position.count;
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(2 * n), 2));
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.color) {
        const werte = new Float32Array(3 * n);
        const ton = new THREE.Color(netz.userData.ton ?? 0xffffff);
        for (let i = 0; i < n; i++) ton.toArray(werte, 3 * i);
        g.setAttribute('color', new THREE.BufferAttribute(werte, 3));
      }
      if (!sammeln.has(mat)) sammeln.set(mat, []);
      sammeln.get(mat)!.push(g);
      this.gruppe.remove(netz);
      netz.geometry.dispose();
      if (++zahl % 8 === 0) yield;
    }
    for (const [mat, teile] of sammeln) {
      yield;
      const gesamt = mergeGeometries(teile);
      const gemeinsam = this.gruppe.children.some(o => o instanceof THREE.Mesh && o.material === mat);
      const ziel = gemeinsam ? mat.clone() : mat;
      // three.js merkt den Wechsel auf Eckfarben nicht selbst: Ohne `needsUpdate` bliebe ein schon übersetztes Programm ohne sie.
      ziel.vertexColors = true; ziel.needsUpdate = true;
      this.teil(ziel, gesamt, 0, 0, 0).visible = !this.gruppe.userData.verborgen;
      for (const g of teile) g.dispose();
    }
  }

  loese() {
    entsorgeRaum(this.gruppe, [this.holz, this.putz, this.torf, this.leder, this.stoff]);
  }
}

/** Nur für eigene Ressourcen. Insbesondere nie den geteilten GLTF-Vorrat der Bewohner anfassen. */
export function entsorgeRaum(gruppe: THREE.Object3D, weitere: THREE.Material[] = []) {
  const bilder = new Set<THREE.Texture>();
  const materialien = new Set(weitere);
  gruppe.traverse(o => {
    if (o instanceof THREE.Light) o.dispose();
    if (!(o instanceof THREE.Mesh)) return;
    if (o instanceof THREE.InstancedMesh) o.dispose();
    o.geometry.dispose();
    for (const m of [o.material].flat()) materialien.add(m);
  });
  for (const m of materialien) {
    for (const wert of Object.values(m)) if (wert instanceof THREE.Texture) bilder.add(wert);
    m.dispose();
  }
  for (const bild of bilder) {
    bild.dispose();
    if (typeof ImageBitmap !== 'undefined' && bild.image instanceof ImageBitmap) bild.image.close();
  }
  gruppe.clear();
}
