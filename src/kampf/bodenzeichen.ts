/**
 * D943: Zeichen am Boden (Warnfächer der Gegner, Fächer der Spielerin, Ring und Bogen der Marke) liegen auf dem Gelände.
 * Bis hierher waren sie starre, waagerechte Scheiben: Am Hang der Felsmulde stand der Warnfächer des Wolfs auf der Talseite
 * frei in der Luft und verschwand auf der Bergseite im Boden — die Ansage war dort nicht zu lesen.
 *
 * Jedes Zeichen hat sein eigenes Netz mit fester Aufteilung; gelegt wird nur, was gerade zu sehen ist.
 */
import * as THREE from 'three';

/** Abstand über dem Gelände in m, gegen Flimmern mit der Bodenfläche. */
export const ZEICHEN_HUB = 0.06;

/** Netz mit `ringe` × `teile` Feldern, noch ohne Form. */
export function bodenzeichenNetz(ringe: number, teile: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), ecken: number[] = [];
  for (let r = 0; r < ringe; r++) for (let t = 0; t < teile; t++) {
    const a = r * (teile + 1) + t, b = a + 1, c = a + teile + 1, d = c + 1;
    // Von oben gesehen gegen den Uhrzeigersinn.
    ecken.push(a, b, d, a, d, c);
  }
  g.setIndex(ecken);
  const lage = new THREE.BufferAttribute(new Float32Array((ringe + 1) * (teile + 1) * 3), 3);
  lage.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', lage);
  g.userData.ringe = ringe; g.userData.teile = teile;
  return g;
}

/**
 * Legt einen Kreisausschnitt auf das Gelände. `innen`/`aussen` sind Radien in m, der Ausschnitt reicht von `von` bis `bis`
 * (Bogenmass, 0 = Blickrichtung −Z, positiv nach links). `ort` und `blick` sind Stelle und Drehung des Trägers in der Welt;
 * das Netz liegt in dessen Raum, `ort.y` ist seine Höhe.
 */
export function legeBodenzeichen(g: THREE.BufferGeometry, innen: number, aussen: number, von: number, bis: number,
  ort: { x: number; y: number; z: number }, blick: number, hoeheAn: (x: number, z: number) => number, hub = ZEICHEN_HUB): void {
  const lage = g.getAttribute('position') as THREE.BufferAttribute, { ringe, teile } = g.userData as { ringe: number; teile: number };
  const c = Math.cos(blick), s = Math.sin(blick);
  for (let r = 0, i = 0; r <= ringe; r++) {
    const radius = innen + (aussen - innen) * r / ringe;
    for (let t = 0; t <= teile; t++, i++) {
      const w = bis + (von - bis) * t / teile, x = -Math.sin(w) * radius, z = -Math.cos(w) * radius;
      lage.setXYZ(i, x, hoeheAn(ort.x + c * x + s * z, ort.z - s * x + c * z) - ort.y + hub, z);
    }
  }
  lage.needsUpdate = true;
}
