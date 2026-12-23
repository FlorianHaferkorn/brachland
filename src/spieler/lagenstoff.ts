/**
 * D760: Mehrere gekachelte Stoffe in einem Zeichenaufruf. `tools/heldfein.mjs` legt die Bilder als senkrechten Stapel
 * quadratischer Lagen ins Modell, das Eckfeld `_lage` nennt die Lage. Daraus wird je Kanal eine Bildreihe
 * (`DataArrayTexture`): Jede Lage kachelt und verkleinert für sich, ohne Farbe aus der Nachbarlage.
 * Der Bruchteil von `_lage` rückt die Tiefe entlang des Blicks nach hinten (0,3 = 6 cm, D920): Die Hose liegt so auch dann hinter
 * der Schürze, wenn sich das Knie beim Beugen durch das Tuch schiebt. Das Bild der Ecke bleibt, nur die Verdeckung ändert sich.
 */
import * as THREE from 'three';

const reihen = new WeakMap<object, THREE.DataArrayTexture>();

/** Senkrechter Bildstapel → Bildreihe. `null`, solange kein Bild vorliegt (Tests ohne Browser). */
function bildreihe(t: THREE.Texture | null): THREE.DataArrayTexture | null {
  const bild = t?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!t || !bild?.width || typeof document === 'undefined') return null;
  const alt = reihen.get(bild);
  if (alt) return alt;
  const b = bild.width, lagen = bild.height / b;
  if (!Number.isInteger(lagen)) throw new Error(`Lagenstoff: ${b} × ${bild.height} ist kein Stapel quadratischer Lagen`);
  const flaeche = document.createElement('canvas');
  flaeche.width = b; flaeche.height = bild.height;
  const stift = flaeche.getContext('2d', { willReadFrequently: true })!;
  stift.drawImage(bild, 0, 0);
  const reihe = new THREE.DataArrayTexture(new Uint8Array(stift.getImageData(0, 0, b, bild.height).data.buffer), b, b, lagen);
  reihe.format = THREE.RGBAFormat; reihe.type = THREE.UnsignedByteType; reihe.colorSpace = t.colorSpace;
  reihe.wrapS = reihe.wrapT = THREE.RepeatWrapping;
  reihe.minFilter = THREE.LinearMipmapLinearFilter; reihe.magFilter = THREE.LinearFilter;
  reihe.generateMipmaps = true; reihe.anisotropy = 4; reihe.needsUpdate = true;
  reihen.set(bild, reihe);
  return reihe;
}

/** Bildreihen der Lagenstoffe unter `o` vorab anlegen, je Bild eine: In einem Zug kostete das bis zu 17 ms (D930). `lagenShader` findet sie danach fertig vor. */
export async function bereiteLagen(o: THREE.Object3D, warte: () => Promise<boolean>): Promise<boolean> {
  const bilder = new Set<THREE.Texture>();
  o.traverse(k => { if (k instanceof THREE.Mesh) for (const m of [k.material].flat() as THREE.MeshStandardMaterial[]) if (m.name === 'Brachland Lagenstoff') for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) bilder.add(t); });
  for (const t of bilder) { if (!await warte()) return false; bildreihe(t); }
  return true;
}

const vonMaterial = new WeakMap<THREE.Material, THREE.DataArrayTexture[]>();
/** Bildreihen eines umgestellten Materials: Sie hängen nur am Schattierer, wer vorlädt oder freigibt, findet sie hier (D929). */
export const lagenbilder = (mat: THREE.Material): readonly THREE.DataArrayTexture[] => vonMaterial.get(mat) ?? [];

/** Material eines Netzes mit `_lage` auf Bildreihen umstellen. Wiederholte Aufrufe ändern nichts. */
export function lagenShader(mat: THREE.MeshStandardMaterial): void {
  if (mat.userData.lagenstoff) return;
  const farbe = bildreihe(mat.map), normale = bildreihe(mat.normalMap), rau = bildreihe(mat.roughnessMap);
  if (!farbe || !normale || !rau) return;
  mat.userData.lagenstoff = true;
  vonMaterial.set(mat, [farbe, normale, rau]);
  // Der Lader dreht ohne Tangentenfeld die grüne Richtung der Normalenkarte über das Vorzeichen um.
  const gruen = Math.sign(mat.normalScale.y) || 1;
  mat.map = mat.normalMap = mat.roughnessMap = mat.metalnessMap = null;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { lagenFarbe: { value: farbe }, lagenNormale: { value: normale }, lagenRau: { value: rau } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float _lage;\nvarying vec2 vStoffUv;\nvarying float vLage;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStoffUv = uv; vLage = _lage;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        float zurueck = .2 * (_lage - floor(_lage + .5));
        if (zurueck > .001) { vec4 hinten = projectionMatrix * vec4(mvPosition.xyz * (1. + zurueck / length(mvPosition.xyz)), 1.); gl_Position.z = hinten.z / hinten.w * gl_Position.w; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2DArray lagenFarbe, lagenNormale, lagenRau;
        varying vec2 vStoffUv;
        varying float vLage;`)
      .replace('#include <map_fragment>', `vec3 stoffort = vec3(vStoffUv, floor(vLage + .5));
        diffuseColor *= vec4(texture(lagenFarbe, stoffort).rgb, 1.);`)
      .replace('#include <roughnessmap_fragment>', 'vec3 stoffrau = texture(lagenRau, stoffort).rgb;\nfloat roughnessFactor = roughness * stoffrau.g;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * stoffrau.b;')
      .replace('#include <normal_fragment_maps>', `{
        // Tangenten aus den Bildableitungen wie im Standardmaterial ohne Tangentenfeld.
        vec3 dxOrt = dFdx(-vViewPosition), dyOrt = dFdy(-vViewPosition);
        vec2 dxUv = dFdx(vStoffUv), dyUv = dFdy(vStoffUv);
        vec3 qy = cross(dyOrt, normal), qx = cross(normal, dxOrt);
        vec3 T = qy * dxUv.x + qx * dyUv.x, B = qy * dxUv.y + qx * dyUv.y;
        float laenge = max(dot(T, T), dot(B, B)), mass = laenge == 0. ? 0. : inversesqrt(laenge);
        vec3 karte = texture(lagenNormale, stoffort).xyz * 2. - 1.;
        normal = normalize(T * (mass * karte.x * faceDirection) + B * (${gruen.toFixed(1)} * mass * karte.y * faceDirection) + normal * karte.z);
      }`);
  };
  mat.customProgramCacheKey = () => 'brachland-lagenstoff-v2';
  mat.needsUpdate = true;
}
