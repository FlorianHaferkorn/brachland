/**
 * BRACHLAND — Figuren außerhalb des Bildes nicht zeichnen (D735)
 *
 * Bewegte Figuren liefen bisher ohne Sichtprüfung: Die Dorfbewohner und der Flussvater kosteten auch einen Kilometer entfernt
 * jedes Bild rund 270 Zeichenaufrufe, im Hauptbild und im Schatten. Jetzt trägt jedes Netz eine feste Kugel um die ganze Figur,
 * weit genug für jede Haltung. Kamera und Sonnenkarte prüfen sie getrennt, ein Schatten von außerhalb des Bildes bleibt also.
 * Hinter `weite` Metern ruht die Figur ganz. `?figurgrenze=0` = alt.
 */
import { Matrix4, Mesh, Sphere, Vector3, type Object3D } from 'three';
import { ORTSPARAMETER } from '../spiel/zielort.js';

export const FIGURGRENZE_AN = ORTSPARAMETER.get('figurgrenze') !== '0';
/** Ein Mensch ist hier rund vier Bildpunkte hoch, der Nebel lässt höchstens ein Zehntel des Kontrasts stehen. */
export const MENSCH_WEITE = 800;
/** Der Flussvater ist sechs Meter lang. */
export const FLUSSVATER_WEITE = 1500;

export interface Figurgrenze { ruhe(ruht: boolean): void; loese(): void }

/** `mitte` und `radius` gelten im Raum von `wurzel`, dem Modell mit den Füßen im Ursprung. */
export function begrenzeFigur(wurzel: Object3D, mitte: Vector3, radius: number): Figurgrenze {
  wurzel.updateWorldMatrix(true, true);
  const zurueck: (() => void)[] = [], raum = new Matrix4();
  wurzel.traverse(o => {
    if (!(o instanceof Mesh)) return;
    const m = o as Mesh & { boundingSphere?: Sphere | null }, hatte = 'boundingSphere' in m, alt = m.boundingSphere, pruefte = m.frustumCulled;
    raum.copy(m.matrixWorld).invert().multiply(wurzel.matrixWorld);
    m.boundingSphere = new Sphere(mitte.clone(), radius).applyMatrix4(raum);
    m.frustumCulled = true;
    zurueck.push(() => { m.frustumCulled = pruefte; if (hatte) m.boundingSphere = alt; else delete m.boundingSphere; });
  });
  // Eine ruhende Figur rechnet auch ihre Knochen nicht nach.
  const lagen = wurzel.updateMatrixWorld;
  let ruht = false;
  wurzel.updateMatrixWorld = function (erzwungen) { if (!ruht) lagen.call(this, erzwungen); };
  return {
    ruhe(neu) { ruht = neu; },
    loese() { wurzel.updateMatrixWorld = lagen; for (const f of zurueck) f(); },
  };
}
