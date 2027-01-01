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

/**
 * D1342: Lichtwerte dunkler Stoffe. `boden` = kleinster Rückwurf eines Stoffs: Echter schwarzer Stoff strahlt 3 bis 4 % zurück, einzelne Lagen lagen bei 1,6 %. Eingestellt an der Studie der Brachgängerin: Kapuze zu Stirn dort 0,14 bis 0,25, vorher im Spiel 0,07. Die Fasern behalten ihren Unterschied, gerechnet wird mit dem Mittel der Lage.
 * `himmel` = so viel mehr Umgebungslicht nehmen dunkle Stoffe auf. Das ist eine benannte Abweichung von der Wirklichkeit (D398): Die Tonwertkurve drückt alles unter 2 % ins Schwarze, das Auge täte das nicht. Heller Stoff bleibt unberührt.
 */
export const STOFFLICHT = { boden: .026, himmel: .55, dunkel: .035, hell: .13 } as const;
/** Lagen des Oberteils je Modell: Nur sie nehmen die gewählte Kleiderfarbe an. Reihenfolge der Lagen siehe `tools/heldfein.mjs`. */
export const OBERTEIL: Readonly<Record<string, readonly number[]>> = { 'w-waldlaeufer': [0], 'm-waldlaeufer': [0], 'w-magd': [0, 1], 'w-alte': [0, 1], 'm-bursche': [0], 'm-wirt': [0], 'm-foerster': [3], 'w-schmiedin': [0] };
interface Stoffwerte { uKleidton: { value: THREE.Vector4 }; uOberteil: { value: number }; uStofflicht: { value: THREE.Vector4 } }
const stoffwerte = (mat: THREE.Material): Stoffwerte => (mat.userData.stoffwerte ??= { uKleidton: { value: new THREE.Vector4(1, 1, 1, 0) }, uOberteil: { value: 0 }, uStofflicht: { value: new THREE.Vector4(STOFFLICHT.boden, STOFFLICHT.himmel, STOFFLICHT.dunkel, STOFFLICHT.hell) } }) as Stoffwerte;
/** Gewählte Kleiderfarbe auf die Lagen des Oberteils legen, ohne Angabe bleibt der Stoff der Vorlage. */
export function faerbeOberteil(mat: THREE.Material, modell: string, farbe: string | undefined): void {
  const w = stoffwerte(mat), f = new THREE.Color(farbe ?? '#ffffff');
  w.uKleidton.value.set(f.r, f.g, f.b, farbe ? .7 : 0); w.uOberteil.value = (OBERTEIL[modell] ?? []).reduce((s, l) => s + 2 ** l, 0);
}

/** Material eines Netzes mit `_lage` auf Bildreihen umstellen. Wiederholte Aufrufe ändern nichts. */
export function lagenShader(mat: THREE.MeshStandardMaterial): void {
  if (mat.userData.lagenstoff) return;
  const farbe = bildreihe(mat.map), normale = bildreihe(mat.normalMap), rau = bildreihe(mat.roughnessMap);
  if (!farbe || !normale || !rau) return;
  mat.userData.lagenstoff = true;
  vonMaterial.set(mat, [farbe, normale, rau]);
  // Der Lader dreht ohne Tangentenfeld die grüne Richtung der Normalenkarte über das Vorzeichen um.
  // D1575: Nur die Försterprobe trägt auf UV1 eine zweite, ungekachelte
  // Karte. Rot liest three.js als Verdeckung, GB sind die Neigungen
  // entlang der Stoffkarte vor der Umkehr der grünen Achse durch glTF.
  const falten = mat.userData.stofffall === true && !!mat.aoMap;
  // D1575: Der Abgleich aus dem Fotolauf gehört hinter die Anhebung
  // dunkler Stoffe. Sonst hebt der Mindestwert die Abdunklung wieder auf.
  const filz = falten && Array.isArray(mat.userData.filzabgleich)
    ? new THREE.Vector3().fromArray(mat.userData.filzabgleich) : null;
  // D1823, D1825: Abrieb der Jacke auf UV1. Rot ist die Farbe als Faktor (0,5 = unverändert, Wurzelmass bis 4), GB sind die Neigungen der Falten wie bei `falten`.
  const abrieb = mat.userData.abrieb === true && !!mat.aoMap;
  const gruen = Math.sign(mat.normalScale.y) || 1;
  if (abrieb) mat.aoMapIntensity = 0; // Der Platz trägt Farbe, keine Verdeckung.
  mat.map = mat.normalMap = mat.roughnessMap = mat.metalnessMap = null;
  mat.onBeforeCompile = sh => {
    if (filz) sh.uniforms.uFilzabgleich = { value: filz };
    Object.assign(sh.uniforms, stoffwerte(mat), { lagenFarbe: { value: farbe }, lagenNormale: { value: normale }, lagenRau: { value: rau } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float _lage;\nvarying vec2 vStoffUv;\nvarying float vLage;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStoffUv = uv; vLage = _lage;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        float zurueck = .2 * (_lage - floor(_lage + .5));
        if (zurueck > .001) { vec4 hinten = projectionMatrix * vec4(mvPosition.xyz * (1. + zurueck / length(mvPosition.xyz)), 1.); gl_Position.z = hinten.z / hinten.w * gl_Position.w; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2DArray lagenFarbe, lagenNormale, lagenRau;${filz ? ' uniform vec3 uFilzabgleich;' : ''}
        uniform vec4 uKleidton, uStofflicht; uniform float uOberteil;
        float stoffhell = 1.;${abrieb ? ' float abgewetzt = 1.;' : ''}
        const vec3 STOFFLUM = vec3(.2126, .7152, .0722);
        varying vec2 vStoffUv;
        varying float vLage;`)
      .replace('#include <map_fragment>', `vec3 stoffort = vec3(vStoffUv, floor(vLage + .5));
        diffuseColor *= vec4(texture(lagenFarbe, stoffort).rgb, 1.);
        ${abrieb ? 'if (stoffort.z == 0.) { float ab = texture2D(aoMap, vAoMapUv).r * 2.; abgewetzt = ab * ab; /* Blanke Baumwolle ist grauer als gewachste. */ diffuseColor.rgb = abgewetzt * mix(diffuseColor.rgb, dot(diffuseColor.rgb, STOFFLUM) * vec3(1.16, .98, .8), clamp(.7 * (abgewetzt - 1.), 0., .5)); }' : ''}
        { // D1342: Mittel der Lage samt Eckfarbe
          vec3 mittel = max(textureLod(lagenFarbe, stoffort, 16.).rgb * vColor.rgb, vec3(.0005)); float m = dot(mittel, STOFFLUM);
          if (uKleidton.a > 0. && mod(floor(uOberteil / exp2(stoffort.z)), 2.) > .5) {
            float w = dot(uKleidton.rgb, STOFFLUM), heller = clamp(pow(w / m, .35), .7, 1.4);
            vec3 zug = mix(vec3(1.), clamp(uKleidton.rgb * (m / w) / mittel, .3, 3.), uKleidton.a) * heller; diffuseColor.rgb *= zug; m = dot(mittel * zug, STOFFLUM);
          }
          float heb = sqrt(1. + (uStofflicht.x * uStofflicht.x) / (m * m)); diffuseColor.rgb *= min(heb, 4.);${filz ? ' if (stoffort.z == 3.) diffuseColor.rgb *= uFilzabgleich;' : ''}
          stoffhell = 1. + uStofflicht.y * (1. - smoothstep(uStofflicht.z, uStofflicht.w, m * heb));
        }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse *= stoffhell;
        { // D1406: Flaum (Rot der Rauheit, 1 = keiner). Abstehende Wollhärchen fangen am Umriss Licht, der Rand wird weich und hell statt dunkel.
          float flaum = 1. - smoothstep(.1, .9, stoffrau.r), umriss = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), schein = 1. + 1.1 * flaum * umriss * umriss * umriss;
          reflectedLight.directDiffuse *= schein; reflectedLight.indirectDiffuse *= schein;
        }`)
      .replace('#include <roughnessmap_fragment>', 'vec3 stoffrau = texture(lagenRau, stoffort).rgb;\nfloat roughnessFactor = roughness * stoffrau.g;' + (abrieb ? '\n// Gewachstes Tuch glänzt matt, wo es abgewetzt ist, steht die blanke Faser.\nroughnessFactor *= mix(.78, 1., smoothstep(.7, 1.3, abgewetzt));' : ''))
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * stoffrau.b;')
      .replace('#include <normal_fragment_maps>', `{
        // Tangenten aus den Bildableitungen wie im Standardmaterial ohne Tangentenfeld.
        vec3 dxOrt = dFdx(-vViewPosition), dyOrt = dFdy(-vViewPosition);
        vec2 dxUv = dFdx(vStoffUv), dyUv = dFdy(vStoffUv);
        vec3 qy = cross(dyOrt, normal), qx = cross(normal, dxOrt);
        vec3 T = qy * dxUv.x + qx * dyUv.x, B = qy * dxUv.y + qx * dyUv.y;
        float laenge = max(dot(T, T), dot(B, B)), mass = laenge == 0. ? 0. : inversesqrt(laenge);
        vec3 karte = texture(lagenNormale, stoffort).xyz * 2. - 1.;
        ${falten || abrieb ? 'karte.xy += (texture2D(aoMap, vAoMapUv).gb - vec2(128. / 255.)) * vec2(1., -1.) * karte.z;' : ''}
        normal = normalize(T * (mass * karte.x * faceDirection) + B * (${gruen.toFixed(1)} * mass * karte.y * faceDirection) + normal * karte.z);
      }`);
  };
  mat.customProgramCacheKey = () => filz ? 'brachland-lagenstoff-v4-filz' : falten ? 'brachland-lagenstoff-v4-falten' : abrieb ? 'brachland-lagenstoff-v4-abrieb' : 'brachland-lagenstoff-v4';
  mat.needsUpdate = true;
}
