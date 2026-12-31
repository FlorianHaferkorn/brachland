/**
 * BRACHLAND — Spiegelbild in Scheiben (D1811)
 *
 * Über der Flut kostet das Spiegelbild am Wehr rund 13 ms je Bild (M1, 1920×1080): Es zeichnet Wald, Wehr und Tier ein zweites Mal.
 * Trübes, bewegtes Wasser verrät nicht, ob sein Spiegelbild einige Hundertstelsekunden alt ist. Deshalb entsteht es hier in Teilen über
 * mehrere Bilder in einem zweiten Ziel; das Wasser liest so lange das letzte ganze Spiegelbild mit dessen eigener Matrix. Für ruhende Dinge
 * bleibt es dadurch auch bei bewegter Kamera an der richtigen Stelle (Abweichung nach D398: Bewegtes spiegelt sich leicht verspätet).
 */
import * as THREE from 'three';

export type Zeichenbar = THREE.Object3D & { material?: THREE.Material | THREE.Material[]; geometry?: THREE.BufferGeometry };
const istZeichenbar = (o: THREE.Object3D): o is Zeichenbar => (o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine;

/** Aufwand eines Netzes in Dreiecken; ein Aufruf zählt wie einige Hundert. */
export function aufwand(o: Zeichenbar): number {
  const g = o.geometry; if (!g) return 0;
  const ecken = Math.min(g.index?.count ?? g.getAttribute('position')?.count ?? 0, g.drawRange.count), anzahl = (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1;
  return 400 + ecken / 3 * anzahl;
}

/** Teilt alles Sichtbare in `n` Scheiben gleichen Aufwands. Der Himmel (ohne Tiefe) kommt zuerst, Durchsichtiges zuletzt. */
export function teileAuf(szene: THREE.Object3D, n: number, ohne: ReadonlySet<THREE.Object3D>): THREE.Object3D[][] {
  const teile: THREE.Object3D[][] = Array.from({ length: n }, () => []), last = new Float64Array(n), frei: Zeichenbar[] = [];
  const lege = (o: Zeichenbar, i: number) => { teile[i].push(o); last[i] += aufwand(o); };
  szene.traverseVisible(o => {
    if (!istZeichenbar(o) || ohne.has(o)) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (m && !m.depthWrite && m.side === THREE.BackSide) lege(o, 0); else if (m?.transparent) lege(o, n - 1); else frei.push(o);
  });
  for (const o of frei) { let i = 0; for (let k = 1; k < n; k++) if (last[k] < last[i]) i = k; lege(o, i); }
  return teile;
}

/** Zeichnet nur Scheibe `i`: Die übrigen Netze sind für diesen Aufruf in keiner Ebene. Danach ist alles wie vorher. */
export function nurScheibe(gl: THREE.WebGLRenderer, szene: THREE.Scene, teile: readonly THREE.Object3D[][], i: number, zeichne: () => void): void {
  const weg: THREE.Object3D[] = [], masken: number[] = [];
  teile.forEach((t, k) => { if (k !== i) for (const o of t) { weg.push(o); masken.push(o.layers.mask); o.layers.mask = 0; } });
  const loeschen = gl.autoClear, grund = szene.background, schatten = gl.shadowMap.needsUpdate;
  // Eine fällige Schattenkarte darf nicht aus einer Scheibe entstehen: Ihr fehlten die anderen Werfer. Das Hauptbild zeichnet sie.
  gl.shadowMap.needsUpdate = false;
  if (i > 0) { gl.autoClear = false; szene.background = null; }
  try { zeichne(); } finally { weg.forEach((o, k) => { o.layers.mask = masken[k]; }); gl.autoClear = loeschen; szene.background = grund; gl.shadowMap.needsUpdate = schatten; }
}

/** Nach einem Sprung oder schnellen Schwenk taugt das alte Spiegelbild nicht mehr; dann entsteht es einmal ganz. */
export const SPRUNG = { weg: 4, winkel: .5 } as const;
/** So viel weiter als das Bild reicht das Spiegelbild, damit beim Schwenken am Rand nichts fehlt. */
export const UEBERSTAND = 1.12;
