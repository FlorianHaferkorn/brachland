import { Vector3, type Camera, type MeshStandardMaterial, type Object3D } from 'three';

/**
 * Die D660-Wehrfurt zeigt die erste Blattlage rund 1,1 m vor dem Auge.
 * Die volle Öffnung folgt der Figur. Davor werden die vorhandenen,
 * weltfesten Blattlöcher bei sehr großem Bildanteil sanft erweitert.
 * Die Grenzen sind Meter. Die Mindesttiefe begrenzt die Breite beim Einziehen.
 */
export const WEIDENSICHT = {
  oben: 1.56, unten: 0.40, innen: 0.49, aussen: 0.86,
  nah: 1.85, fern: 3.20, mindesttiefe: 4.0,
  auge: 0.38, auslauf: 2.25, auflichtung: 0.96,
  rumpf: 0.25, schulter: 0.58, durchblick: 0.82, bis: 6.0,
} as const;

const w = WEIDENSICHT;
const glsl = /* glsl */ `
  if (uWeideOben.z > 0.0 && vViewPosition.z < min(${w.bis.toFixed(1)}, max(uWeideOben.z, uWeideUnten.z))) {
    // Gleicher Strahl wie der Blattpunkt, auf die Tiefe der Körperachse projiziert.
    vec2 vonOben = -vViewPosition.xy / vViewPosition.z - uWeideOben.xy;
    vec2 achse = uWeideUnten.xy - uWeideOben.xy;
    float t = clamp(dot(vonOben, achse) / max(dot(achse, achse), 1e-8), 0.0, 1.0);
    float tiefe = 1.0 / mix(1.0 / uWeideOben.z, 1.0 / uWeideUnten.z, t);
    float seitlich = length(vonOben - t * achse) * max(${w.mindesttiefe.toFixed(1)}, tiefe);
    float entfernung = length(vViewPosition);
    float davor = smoothstep(0.06, 0.38, tiefe - vViewPosition.z);
    float offen = (1.0 - smoothstep(${w.innen}, ${w.aussen}, seitlich))
      * (1.0 - smoothstep(${w.nah}, ${w.fern.toFixed(2)}, entfernung)) * davor;
    if (offen >= 1.0) discard;
    // Direkt am Auge belegen die Blattmassen große Bildteile.
    // Weiter vorn nur den schmalen Bereich vor dem Körper lichten.
    float amAuge = ${w.auflichtung} * (1.0 - smoothstep(${w.auge}, ${w.auslauf}, entfernung));
    float amKoerper = ${w.durchblick} * (1.0 - smoothstep(${w.rumpf}, ${w.schulter}, seitlich))
      * (1.0 - smoothstep(${(w.bis-1).toFixed(1)}, ${w.bis.toFixed(1)}, entfernung));
    schwelle *= 1.0 - davor * max(amAuge, amKoerper);
    schwelle *= 1.0 - offen;
  }
`;

/** Nur auf das eigene Farbmaterial einer starren Weidenkrone anwenden.
 * Der Schatten hat sein eigenes Tiefenmaterial. Die Spiegelkamera bekommt
 * in jedem Durchgang die unveränderte Lochschwelle. */
export function mitWeidensicht(material: MeshStandardMaterial, haupt: Camera,
  ziel: { readonly current: Object3D | null }): void {
  const oben = new Vector3(), unten = new Vector3();
  const zeichne = material.onBeforeRender;
  material.onBeforeRender = function (gl, szene, kamera, geo, objekt, gruppe) {
    zeichne.call(this, gl, szene, kamera, geo, objekt, gruppe);
    const figur = ziel.current;
    oben.z = 0;
    if (kamera !== haupt || !figur || !figur.visible) return;
    oben.setFromMatrixPosition(figur.matrixWorld);
    unten.copy(oben);
    oben.y += w.oben;
    unten.y += w.unten;
    oben.applyMatrix4(kamera.matrixWorldInverse);
    unten.applyMatrix4(kamera.matrixWorldInverse);
    if (oben.z >= -0.2 || unten.z >= -0.2) { oben.z = 0; return; }
    oben.set(oben.x / -oben.z, oben.y / -oben.z, -oben.z);
    unten.set(unten.x / -unten.z, unten.y / -unten.z, -unten.z);
  };
  const vorher = material.onBeforeCompile, schluessel = material.customProgramCacheKey();
  material.customProgramCacheKey = () => schluessel + '-weidensicht-2';
  material.onBeforeCompile = function (shader, gl) {
    vorher.call(this, shader, gl);
    // Einsetzen vor der D209-Abkürzung, damit auch streifende Blattflächen
    // im Kern frei werden. Dasselbe Rauschen weiterverwenden, kein zweiter Test.
    const anker = 'if (schwelle < 0.875) {';
    shader.uniforms.uWeideOben = { value: oben };
    shader.uniforms.uWeideUnten = { value: unten };
    shader.fragmentShader = 'uniform vec3 uWeideOben, uWeideUnten;\n' +
      (shader.fragmentShader.includes(anker) ? shader.fragmentShader.replace(anker, glsl + anker)
        // D745: Hängekarten haben keine Lochschwelle. Dort löst sich das Blatt im Bildraster auf.
        : shader.fragmentShader.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
  { float schwelle = 1.0; ${glsl}
    if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > schwelle) discard; }`));
  };
}
