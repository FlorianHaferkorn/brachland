/**
 * D1087: Rückstrahlung für jeden Sonnenstand. Das Ortslicht kennt sie nur für die Sonne des Zielbilds; auf der wirklichen
 * Bahn (D758) fiel sie weg, Schattenseiten neben besonnten Mauern lagen fast schwarz. `tools/ruecklicht.ts` bäckt sie für
 * Stützzeiten, hier wird daraus das Feld der aktuellen Sonne gemischt. Der Shader liest weiter nur eine Karte.
 */
import * as THREE from 'three';

export class Rueckstrahlung {
  /** Gehören als Uniform an die Materialien; ihr Wert wechselt mit der Sonne. */
  readonly karte: { value: THREE.Data3DTexture };
  readonly sonne: { value: THREE.Vector3 };
  private readonly stuetzen: THREE.Vector3[] = [];
  private readonly felder: Uint8Array;
  private readonly misch: THREE.Data3DTexture;
  private readonly stand = new THREE.Vector3();
  private gemischt = false;

  constructor(daten: ArrayBuffer, private readonly grundkarte: THREE.Data3DTexture, private readonly grundsonne: THREE.Vector3) {
    const [version, nx, ny, nz, zahl] = new Float32Array(daten, 0, 5), kopf = 20 + 12 * zahl;
    if (version !== 1087 || !(zahl > 1) || daten.byteLength !== kopf + 3 * nx * ny * nz * zahl) throw Error('Ungültige Rückstrahlung');
    const richtungen = new Float32Array(daten, 20, 3 * zahl);
    for (let i = 0; i < zahl; i++) this.stuetzen.push(new THREE.Vector3().fromArray(richtungen, 3 * i));
    this.felder = new Uint8Array(daten, kopf);
    this.misch = new THREE.Data3DTexture(new Uint8Array(4 * nx * ny * nz), nx, ny, nz);
    this.misch.minFilter = this.misch.magFilter = THREE.LinearFilter;
    this.karte = { value: grundkarte }; this.sonne = { value: grundsonne };
  }

  /** `richtung` zeigt normiert zur Lichtquelle. Neu gemischt wird erst nach einem halben Grad, das sind zwei Spielminuten. */
  stelle(richtung: THREE.Vector3): void {
    if (this.gemischt && this.stand.dot(richtung) > .99996) return;
    let beste = Infinity, von = 0, anteil = 0;
    const sehne = new THREE.Vector3(), ort = new THREE.Vector3();
    for (let i = 0; i + 1 < this.stuetzen.length; i++) {
      sehne.subVectors(this.stuetzen[i + 1], this.stuetzen[i]);
      const t = THREE.MathUtils.clamp(ort.subVectors(richtung, this.stuetzen[i]).dot(sehne) / sehne.lengthSq(), 0, 1);
      const d = ort.copy(this.stuetzen[i]).addScaledVector(sehne, t).normalize().distanceTo(richtung);
      if (d < beste) { beste = d; von = i; anteil = t; }
    }
    this.stand.copy(richtung); this.gemischt = true;
    // Abseits der Bahn (Messstimmung des Zielbilds) gilt weiter das eigens dafür gebackene Feld.
    if (beste > .10) { this.karte.value = this.grundkarte; this.sonne.value = this.grundsonne; return; }
    const ziel = this.misch.image.data as Uint8Array, zahl = ziel.length / 4, a = 3 * zahl * von, b = a + 3 * zahl;
    for (let i = 0; i < zahl; i++) for (let f = 0; f < 3; f++) {
      const va = this.felder[a + 3 * i + f];
      ziel[4 * i + f] = Math.round(va + (this.felder[b + 3 * i + f] - va) * anteil);
    }
    this.misch.needsUpdate = true;
    this.karte.value = this.misch; this.sonne.value = this.stand;
  }

  dispose(): void { this.misch.dispose(); }
}
