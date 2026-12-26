/** D1470–D1473: Versuche ausschließlich für die vom Flutgang gemeldete Ebene. */
import * as THREE from 'three';

export function flutversuche(suche: URLSearchParams) {
  const an = (name: string) => suche.get(name) === '1';
  if (!an('flut')) return;
  const takt = an('fluttakt'), gras = an('flutgras'), laub = an('flutlaub'), holz = an('flutholzsicht');
  return takt || gras || laub || holz ? { takt, gras, laub, holz } : undefined;
}

/** D1470. Die alte Projektionsmatrix ordnet jedem Wasserpunkt wieder seinen Ort im
 * vorigen Bild zu. Keine Tiefenkarte: Bei seitlicher Fahrt bleibt ein Parallaxefehler.
 * Setzungen für den Versuch: höchstens 15 cm Fahrt, 2° Drehung und ein Folgebild. */
export class Flutaufnahme {
  private readonly auge = new THREE.Vector3();
  private readonly blick = new THREE.Quaternion();
  private readonly linse = new THREE.Matrix4();
  private readonly fenster = new THREE.Vector4();
  readonly matrix = new THREE.Matrix4();
  private pegel = 0;
  private szene?: THREE.Scene;

  merke(szene: THREE.Scene, kamera: THREE.PerspectiveCamera, h: number, matrix: THREE.Matrix4, fenster: THREE.Vector4) {
    this.szene = szene;
    this.pegel = h;
    this.auge.copy(kamera.position);
    this.blick.copy(kamera.quaternion);
    this.linse.copy(kamera.projectionMatrix);
    this.matrix.copy(matrix);
    this.fenster.copy(fenster);
  }

  passt(szene: THREE.Scene, kamera: THREE.PerspectiveCamera, h: number) {
    return this.szene === szene && this.pegel === h && this.linse.equals(kamera.projectionMatrix)
      && this.auge.distanceToSquared(kamera.position) <= .15 ** 2
      && this.blick.angleTo(kamera.quaternion) <= THREE.MathUtils.degToRad(2);
  }

  deckt(f: THREE.Vector4) {
    const a = this.fenster;
    return f.z > 0 && f.w > 0 && f.x >= a.x && f.y >= a.y && f.x + f.z <= a.x + a.z && f.y + f.w <= a.y + a.w;
  }
}

/** D1473. Der vollständige Instanzpuffer bleibt für Hauptbild und Sonne erhalten.
 * Ein zweites Netz teilt Geometrie und Material und enthält nur die im Spiegel
 * möglichen Stämme. Deren Hüllen ändern sich mit dem Treibweg und dem Pegel. */
export class Spiegelholz {
  static readonly amNetz = new WeakMap<THREE.Mesh, Spiegelholz>();
  readonly auswahl: THREE.InstancedMesh;
  private readonly quelle: Int32Array;
  private readonly huellen: THREE.Box3[];
  private readonly lage = new THREE.Matrix4();
  private readonly welt = new THREE.Matrix4();
  private readonly ton = new THREE.Color();
  private stand = -1;

  constructor(readonly bestand: THREE.InstancedMesh) {
    const { geometry, material, count } = bestand;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    this.quelle = new Int32Array(count).fill(-1);
    this.huellen = Array.from({ length: count }, () => new THREE.Box3());
    const netz = this.auswahl = new THREE.InstancedMesh(geometry, material, count);
    Spiegelholz.amNetz.set(bestand, this);
    netz.name = bestand.name + ' im Spiegel';
    netz.receiveShadow = bestand.receiveShadow;
    netz.frustumCulled = false;
    netz.visible = false;
    netz.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    netz.matrixAutoUpdate = false;
  }

  begrenze(sicht: THREE.Frustum): void {
    const { bestand, auswahl } = this;
    bestand.updateWorldMatrix(true, false);
    auswahl.matrix.copy(bestand.matrix);
    auswahl.matrixWorldNeedsUpdate = true;
    const neu = this.stand !== bestand.instanceMatrix.version || !this.welt.equals(bestand.matrixWorld);
    if (neu) {
      this.welt.copy(bestand.matrixWorld);
      for (let i = 0; i < bestand.count; i++) {
        bestand.getMatrixAt(i, this.lage);
        // Ein Zentimeter Reserve (Setzung) für Float32 in Weltkoordinaten.
        this.huellen[i].copy(bestand.geometry.boundingBox!).applyMatrix4(this.lage.premultiply(this.welt)).expandByScalar(.01);
      }
      this.stand = bestand.instanceMatrix.version;
    }
    // Die vielen verkeilten Zweige brauchen bei gleicher Auswahl keinen neuen Upload.
    if (neu) this.quelle.fill(-1);
    let n = 0, geaendert = false;
    for (let i = 0; i < bestand.count; i++) {
      if (!sicht.intersectsBox(this.huellen[i])) continue;
      if (this.quelle[n] === i) { n++; continue; }
      this.quelle[n] = i;
      geaendert = true;
      bestand.getMatrixAt(i, this.lage);
      auswahl.setMatrixAt(n, this.lage);
      if (bestand.instanceColor) {
        bestand.getColorAt(i, this.ton);
        auswahl.setColorAt(n, this.ton);
      }
      n++;
    }
    auswahl.count = n;
    if (!geaendert) return;
    auswahl.instanceMatrix.needsUpdate = true;
    if (auswahl.instanceColor) auswahl.instanceColor.needsUpdate = true;
  }
}
