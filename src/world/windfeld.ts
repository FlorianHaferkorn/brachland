/** Dieselbe Böe wie in windphysik.ts, in Weltkoordinaten, auch im Tiefenpass. */
import { PHYSIK, PHYSIK_AKTIV } from '../engine/physik.js';
import { WELLENZAHL, WINDRICHTUNG } from '../engine/windphysik.js';

export const WINDZEIT = { value: 0 };
const w = PHYSIK.wind;
const zahl = (x: number) => x.toFixed(9);
export const WIND_GLSL = `vec2(${zahl(WINDRICHTUNG[0])}, ${zahl(WINDRICHTUNG[1])})`;
export const WOLKENZUG = PHYSIK_AKTIV
  ? `- ${WIND_GLSL} * uZeit * ${zahl(w.tempo * w.wolkenfaktor / 3000)}`
  : '+ vec2(uZeit * 0.0035, uZeit * 0.0012)';

export const WIND_FUNKTIONEN = /* glsl */`
uniform float uWindzeit;
float windtempo(vec2 ort, float zeit) {
  float weg = dot(ort, ${WIND_GLSL}) - ${zahl(w.tempo)} * zeit;
  return ${zahl(w.tempo)} * (1. + ${zahl(w.boe)} * sin(${zahl(WELLENZAHL)} * weg));
}
// Ausschlag auf das vorbereitete Netz begrenzen, damit die Sichtgrenzen halten.
float windlast(vec2 ort) {
  float v = windtempo(ort, uWindzeit);
  return min(1., ${zahl(.5 * PHYSIK.luftdichte / w.bezugsdruck)} * v * v);
}
`;

/** Die Netze sind beliebig gedreht und skaliert. Weltwind in die lokalen
 * orthogonalen Achsen zurückdrehen. Die Auslenkung ist in Modellmetern gegeben. */
export const WIND_INSTANZ = /* glsl */`
  mat4 windMatrix = modelMatrix * instanceMatrix;
  vec3 windLokal = vec3(${WIND_GLSL}.x, 0., ${WIND_GLSL}.y) * mat3(windMatrix);
  windLokal /= max(vec3(1e-6), vec3(length(windMatrix[0].xyz), length(windMatrix[1].xyz), length(windMatrix[2].xyz)));
  windLokal *= windlast(windMatrix[3].xz);
`;

export function mitWindfeld(shader: { uniforms: Record<string, unknown>; vertexShader: string }): void {
  if (!PHYSIK_AKTIV) return;
  shader.uniforms.uWindzeit = WINDZEIT;
  shader.vertexShader = WIND_FUNKTIONEN + shader.vertexShader;
}
