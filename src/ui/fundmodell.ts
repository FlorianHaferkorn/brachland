/** Ein Standbild je gefundenem Modell, kein zweiter Bildlauf im Menü. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ladeFein } from '../kampf/waffenfein.js';
import { SHADERPRUEFUNG_AN } from '../world/shaderpruefung.js';
import { wiesennetz } from '../world/bergwiesenbau.js';

export type Fundmodell = 'schafgarbe' | 'axt' | 'speer' | 'klinge';
const bilder = new Map<Fundmodell, Promise<string>>();

export function fundbild(art: Fundmodell): Promise<string> {
  const bekannt = bilder.get(art);
  if (bekannt) return bekannt;
  const bild = zeichne(art);
  bilder.set(art, bild);
  void bild.catch(() => bilder.delete(art));
  return bild;
}

/** Schafgarbe aus der Bergwiese mit denselben Halmbreiten in m. Die orthogonale
 *  Ansicht ersetzt die Kamera im Windshader, der Fund liegt windgeschützt. */
function schafgarbe() {
  const netz = wiesennetz('schafgarbe', 1609, false);
  const punkt = netz.getAttribute('position'), quer = netz.getAttribute('quer');
  const seite = new THREE.Vector3(), blick = new THREE.Vector3(0, .35, 1);
  for (let i = 0; i < quer.count; ++i) {
    if (!quer.getW(i)) continue;
    seite.fromBufferAttribute(quer, i).cross(blick).normalize().multiplyScalar(quer.getW(i));
    punkt.setXYZ(i, punkt.getX(i) + seite.x, punkt.getY(i) + seite.y, punkt.getZ(i) + seite.z);
  }
  const blume = new THREE.Mesh(netz, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
  blume.rotation.x = Math.atan(.35);
  return blume;
}

async function zeichne(art: Fundmodell) {
  // Ausschnitt, Leuchten und Auflösung sind Setzungen für die Sachansicht.
  const kraut = art === 'schafgarbe' ? schafgarbe() : undefined;
  const stueck = kraut ?? (await ladeFein(art, 0)).clone();
  if (!kraut) stueck.rotation.y = .42;
  stueck.rotation.z = -.26;
  const szene = new THREE.Scene();
  const licht = new THREE.DirectionalLight(0xfff6e8, 3.2);
  licht.position.set(-2, 3, 2);
  szene.add(stueck, licht, new THREE.HemisphereLight(0xfaf8f3, 0x746e64, 1.6));
  const grenzen = new THREE.Box3().setFromObject(stueck, true);
  const mitte = grenzen.getCenter(new THREE.Vector3()), mass = grenzen.getSize(new THREE.Vector3());
  const halb = Math.max(mass.y, mass.x * 1.5) * .52;
  const kamera = new THREE.OrthographicCamera(-halb / 1.5, halb / 1.5, halb, -halb, .01, 10);
  kamera.position.copy(mitte);
  kamera.position.z += 4;
  const zeichner = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  zeichner.debug.checkShaderErrors = SHADERPRUEFUNG_AN;
  const stoffe: THREE.MeshStandardMaterial[] = [];
  let spiegel: THREE.WebGLRenderTarget | undefined;
  try {
    if (!kraut) {
      // Die Spiegelkarte der Spielwelt gehört einem anderen WebGL-Kontext.
      // Für den Stahl nur in der Kopie das Licht eines neutralen Raums spiegeln.
      const raum = new RoomEnvironment(), filter = new THREE.PMREMGenerator(zeichner);
      try { spiegel = filter.fromScene(raum); }
      finally { filter.dispose(); raum.dispose(); }
      szene.environment = spiegel.texture;
      stueck.traverse(teil => {
        if (!(teil instanceof THREE.Mesh) || !(teil.material instanceof THREE.MeshStandardMaterial)) return;
        const stoff = teil.material.clone();
        stoff.envMap = null;
        teil.material = stoff;
        stoffe.push(stoff);
      });
    }
    zeichner.setSize(768, 1152, false);
    zeichner.render(szene, kamera);
    return zeichner.domElement.toDataURL('image/webp', .93);
  } finally {
    // Waffennetze und ihre Texturen bleiben im gemeinsamen Vorrat der Spielszene.
    for (const stoff of stoffe) stoff.dispose();
    spiegel?.dispose();
    kraut?.geometry.dispose();
    kraut?.material.dispose();
    zeichner.dispose();
    zeichner.forceContextLoss();
  }
}
