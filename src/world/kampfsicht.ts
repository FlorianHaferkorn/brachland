import { KAMERAFREI_AN } from '../spieler/kamerafrei.js';
import { TAA_AN } from './echt.js';
import { Vector3, type Camera, type Material, type MeshStandardMaterial, type Object3D } from 'three';

/**
 * D941: Freie Sicht im Kampf. In der Felsmulde stehen Bäume, Efeu und Mauer enger als der Kameraarm lang ist: In vier Filmen
 * lag in 54–89 % der Proben Laub, Ast oder Mauer vor Wolf oder Figur (Laubkarten samt ihren Löchern gezählt), mit beiden Kameras. Näher heranfahren hilft
 * gegen Stämme, nicht gegen Laub. Darum löst sich auf, was **vor** Figur und Gegner steht: ein weicher Schlauch um die Strecke
 * zwischen beiden, dazu alles bis etwa 3 m vor dem Auge (D944, vorher 1,9: ein Stamm 1 m vor der Kamera schwärzte das halbe Bild). Nur das Farbbild; Schatten, Spiegelung und Kollision bleiben ganz.
 * Radien sind Meter in der Tiefe der Kämpfenden, also im Bild überall gleich breit. Die Vorgabe des Spiels glättet keine Kanten:
 * Das Punktraster bleibt sichtbar, darum ist der Rand nur 0,3 m breit (D943, vorher 0,75). Mit TAA wechselt es je Bild und mittelt sich.
 * D947: Mauern sind beidseitig gezeichnet; ihr dunkles Inneres löst sich `innenseite` Meter weiter auf als die Schauseite. Bodenpflanzen gehen nur
 * vor dem Auge weg, sonst wäre der Boden vor der Figur kahl; Efeu geht mit seiner Mauer.
 * Auch vor dem Auge ist der Rand schmal (D946, vorher 1,4 m): Ein Stamm quer im Bild lag sonst ganz im Raster. Über die Abtastpunkte von MSAA
 * wäre der Übergang glatt, aber der Nebel nimmt dort die Tiefe des Stamms und fehlt dahinter; bei doppelter Punktdichte lohnt es nicht.
 */
export const KAMPFSICHT = {
  innen: 1.15, aussen: 1.45, davorAb: 0.45, davorGanz: 1.1, augeGanz: 2.6, augeAb: 3, innenseite: 2.5,
  /** Mitte des Körpers über dem Boden. */
  figur: 0.95, zug: 3,
} as const;
export const KAMPFSICHT_AN = !KAMERAFREI_AN && typeof location !== 'undefined' && new URLSearchParams(location.search).get('kampfsicht') === '1';

/** Von der Kamera je Bild gesetzt: Mitte der Figur, Mitte des Gegners (ohne Ziel dieselbe Stelle), Stärke 0…1. */
export const kampfsicht: { kamera: Camera | null; staerke: number; bild: number; figur: Vector3; gegner: Vector3 } =
  { kamera: null, staerke: 0, bild: 0, figur: new Vector3(), gegner: new Vector3() };

const k = KAMPFSICHT, z = (n: number) => n.toFixed(3);
export const KAMPFSICHT_GLSL = /* glsl */ `
  if (uKampfsicht > 0.001) {
    vec2 ksStrahl = -vViewPosition.xy / vViewPosition.z - uKampfA.xy, ksAchse = uKampfB.xy - uKampfA.xy;
    float ksT = clamp(dot(ksStrahl, ksAchse) / max(dot(ksAchse, ksAchse), 1e-8), 0.0, 1.0);
    float ksTiefe = 1.0 / mix(1.0 / uKampfA.z, 1.0 / uKampfB.z, ksT);
    float ksDavor = ksTiefe - vViewPosition.z;
    float ksSchlauch = (1.0 - smoothstep(${z(k.innen)}, ${z(k.aussen)}, length(ksStrahl - ksT * ksAchse) * ksTiefe))
      * smoothstep(${z(k.davorAb)}, ${z(k.davorGanz)}, ksDavor);
    #ifdef KAMPFSICHT_NUR_AUGE
      ksSchlauch = 0.0;
    #endif
    float ksWeit = length(vViewPosition);
    #ifndef USE_ALPHATEST
      if (!gl_FrontFacing) ksWeit -= ${z(k.innenseite)};
    #endif
    float ksAuge = 1.0 - smoothstep(${z(k.augeGanz)}, ${z(k.augeAb)}, ksWeit);
    if (uKampfsicht * max(ksSchlauch, ksAuge) > fract(52.9829189 * fract(dot(gl_FragCoord.xy + uKampfBild, vec2(0.06711056, 0.00583715))))) discard;
  }
`;

/** Punkt in den Raum des Shaders: Bildstrahl (x/z, y/z) und Tiefe. Falsch, wenn er nicht vor der Kamera liegt. */
export function insBild(p: Vector3, kamera: Camera, aus: Vector3): boolean {
  aus.copy(p).applyMatrix4(kamera.matrixWorldInverse);
  if (aus.z > -0.3) return false;
  aus.set(aus.x / -aus.z, aus.y / -aus.z, -aus.z);
  return true;
}

const fertig = new WeakSet<Material>();
/** `nurAuge`: löst sich nur dicht vor der Kamera auf, nicht im Schlauch vor den Kämpfenden. */
export function mitKampfsicht(material: MeshStandardMaterial, nurAuge = false): void {
  if (fertig.has(material)) return;
  fertig.add(material);
  const a = new Vector3(), b = new Vector3(), staerke = { value: 0 }, bild = { value: 0 };
  const zeichne = material.onBeforeRender;
  material.onBeforeRender = function (gl, szene, kamera, geo, objekt, gruppe) {
    zeichne.call(this, gl, szene, kamera, geo, objekt, gruppe);
    // Jeder Durchgang bekommt seinen eigenen Wert: Die Spiegelkamera sieht den Baum ganz.
    bild.value = TAA_AN ? (kampfsicht.bild % 8) * 5.588238 : 0;
    staerke.value = kamera === kampfsicht.kamera && kampfsicht.staerke > 0.001
      && insBild(kampfsicht.figur, kamera, a) && insBild(kampfsicht.gegner, kamera, b) ? kampfsicht.staerke : 0;
  };
  const vorher = material.onBeforeCompile, schluessel = material.customProgramCacheKey();
  material.customProgramCacheKey = () => schluessel + (nurAuge ? '-kampfsicht-5a' : '-kampfsicht-5');
  material.onBeforeCompile = function (shader, gl) {
    vorher.call(this, shader, gl);
    shader.uniforms.uKampfA = { value: a }; shader.uniforms.uKampfB = { value: b }; shader.uniforms.uKampfsicht = staerke; shader.uniforms.uKampfBild = bild;
    shader.fragmentShader = (nurAuge ? '#define KAMPFSICHT_NUR_AUGE\n' : '') + 'uniform vec3 uKampfA, uKampfB;\nuniform float uKampfsicht, uKampfBild;\n'
      + shader.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + KAMPFSICHT_GLSL);
  };
  material.needsUpdate = true;
}

/** Alle Standardmaterialien unter einem Bauwerk oder einer Baumgruppe; `nurAuge` je Material. */
export function gibKampfsicht(objekt: Object3D, nurAuge?: (m: Material) => boolean): void {
  if (!KAMPFSICHT_AN) return;
  objekt.traverse(o => {
    const m = (o as Object3D & { material?: Material | Material[] }).material;
    for (const n of Array.isArray(m) ? m : m ? [m] : []) if ((n as MeshStandardMaterial).isMeshStandardMaterial) mitKampfsicht(n as MeshStandardMaterial, nurAuge?.(n));
  });
}
