/**
 * BRACHLAND — Stoff der Waffenmodelle (D575).
 *
 * `public/figuren/kampf/waffen.glb` trägt seit D575 Normalen und UV; Farbe, Normal und Rauheit/Metall kommen aus drei
 * gebackenen Karten (`tools/waffenmodelle.py` backt den Stoff aus `tools/waffenframe.py`: Stahl mit Zunder, Anschliff,
 * Riefen, Scharten und Flugrost, Holz mit Längsmaserung und Handglanz, Leder, Messing, Horn). Alle neun Modelle teilen
 * eine Karte; die Materialien der Datei bleiben nach Namen getrennt (`Steel` tönt die Schmiedestufe, D178).
 *
 * `?waffen=d421` lädt zum Vergleich die Modelle vor D575 (`waffen-d421.glb`: flach schattiert, eine Farbe je Teil,
 * ohne Karten) — Länge, Griff und Masse sind in beiden gleich (`tests/waffenmodelle.test.ts`).
 */
import * as THREE from 'three';

const KARTEN = { farbe: '/material/waffen-farbe.webp', normal: '/material/waffen-normal.webp', orm: '/material/waffen-orm.webp' };

/** Vergleich am M1: die Waffen vor D575 statt der neuen Form. */
export function waffenVorD575(): boolean {
  return typeof location !== 'undefined' && new URLSearchParams(location.search).get('waffen') === 'd421';
}

/** Pfad der Waffenmodelle — die neue Datei oder, mit `?waffen=d421`, der Stand vor D575. */
export function waffenmodellPfad(): string {
  return waffenVorD575() ? '/figuren/kampf/waffen-d421.glb' : '/figuren/kampf/waffen.glb';
}

let karten: { farbe: THREE.Texture; normal: THREE.Texture; orm: THREE.Texture } | null = null;

/** Die drei Karten einmal laden und teilen (Cache je Pfad). UV aus glTF: nicht spiegeln. */
function ladeKarten() {
  if (karten) return karten;
  const lader = new THREE.TextureLoader();
  const lade = (pfad: string, farbe: boolean) => {
    const t = lader.load(pfad);
    t.flipY = false;
    t.colorSpace = farbe ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 4;
    return t;
  };
  karten = { farbe: lade(KARTEN.farbe, true), normal: lade(KARTEN.normal, false), orm: lade(KARTEN.orm, false) };
  return karten;
}

/**
 * Hängt die gebackenen Karten an alle Waffenmaterialien unter `wurzel` (nur Netze mit UV — die Datei vor D575 hat
 * keine und bleibt, wie sie war). Mehrfach aufrufbar: ein Material wird nur einmal angezogen.
 */
export function kleideWaffen(wurzel: THREE.Object3D): void {
  if (waffenVorD575()) return;
  wurzel.traverse(o => {
    if (!(o instanceof THREE.Mesh) || !o.geometry.getAttribute('uv')) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!(m instanceof THREE.MeshStandardMaterial) || m.userData.waffenstoff) continue;
      const k = ladeKarten();
      m.map = k.farbe;
      m.normalMap = k.normal;
      // glTF-UV ohne Tangenten: Die Normalkarte braucht ein gespiegeltes y (wie GLTFLoader es selbst setzt).
      m.normalScale.set(1, -1);
      m.roughnessMap = k.orm;
      m.metalnessMap = k.orm;
      m.color.setRGB(1, 1, 1);
      m.roughness = 1;
      m.metalness = 1;
      m.userData.waffenstoff = true;
      m.needsUpdate = true;
    }
  });
}

/**
 * Schmiedestufe auf den Stahl (D178): heller und glatter mit der Stufe. Ohne Karte wie bisher (Farbe × 1,35 je Stufe,
 * Metall 0,5 + 0,2 · Stufe, Rauheit 0,6 − 0,15 · Stufe); mit Karte bleibt Metall bei der Karte und die Rauheit sinkt als
 * Faktor auf ihr — die Karte trägt schon Zunder, Anschliff und Rost.
 */
export function toeneWaffenstahl(mat: THREE.MeshStandardMaterial, stufe: number): void {
  mat.userData.grund ??= mat.color.clone();
  mat.color.copy(mat.userData.grund as THREE.Color).multiplyScalar(1 + (mat.userData.waffenstoff ? 0.15 : 0.35) * Math.min(2, stufe));
  if (mat.userData.waffenstoff) {
    mat.metalness = 1;
    mat.roughness = Math.max(0.6, 1 - 0.15 * stufe);
    return;
  }
  mat.metalness = Math.min(1, 0.5 + 0.2 * stufe);
  mat.roughness = Math.max(0.2, 0.6 - 0.15 * stufe);
}
