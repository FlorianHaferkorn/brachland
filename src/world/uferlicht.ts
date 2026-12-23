/**
 * D757: Wasserlicht am Felsmuldenbecken — Kaustik auf dem Grund und nasse Ufersteine. Beides rechnet das Gestein selbst,
 * ohne zusätzlichen Durchgang. Wellen bündeln die Sonne zu einem Netz heller Linien; im Mittel kommt gleich viel Licht an.
 */
import type * as THREE from 'three';

/** Wasserspiegel des Beckens in Welthöhe (`felsmuldenbecken.ts`). */
export const BECKEN_HOEHE = 453.24328;
/** Uhr der Wellen in Sekunden. */
export const UFERZEIT = { value: 0 };
/** Mittel von `netzbild` über eine große Fläche, `tests/uferlicht.test.ts` rechnet nach. */
export const NETZMITTEL = .155;

/** Dieselben Formeln wie in GLSL, für den Test des Mittelwerts. */
function ufernetz(x: number, y: number, t: number): number {
  x += .55 * Math.sin(y * 1.3 + t * .9); y += .55 * Math.cos(x * 1.5 - t * .8);
  x += .22 * Math.sin(y * 3.1 - t * 1.4); y += .22 * Math.cos(x * 3.4 + t * 1.2);
  return Math.exp(-7 * Math.abs(Math.sin(x) * Math.cos(y)));
}

/** Zwei gedrehte Wellenzüge; x und z in Metern auf dem Wasserspiegel. */
export function netzbild(x: number, z: number, t: number): number {
  const a = ufernetz(x * 5.2, z * 5.2, t);
  return .5 * a + .5 * Math.min(a, ufernetz((.8 * x + .6 * z) * 4.3 + 3.7, (-.6 * x + .8 * z) * 4.3 + 3.7, t * .87));
}

const PARS = /* glsl */`
uniform float uUferzeit;
float ufernetz(vec2 p, float t) {
  p.x += .55 * sin(p.y * 1.3 + t * .9); p.y += .55 * cos(p.x * 1.5 - t * .8);
  p.x += .22 * sin(p.y * 3.1 - t * 1.4); p.y += .22 * cos(p.x * 3.4 + t * 1.2);
  return exp(-7. * abs(sin(p.x) * cos(p.y)));
}
`;

/** Ergänzt Ufersteine, Kiesel und den Boden der Felsmulde. Wirkt nur auf der Beckenfläche: Der Hang daneben liegt tiefer
 * als der Wasserspiegel und ist trotzdem trocken. */
export function uferlicht(m: THREE.MeshStandardMaterial): void {
  const grund = m.onBeforeCompile, schluessel = m.customProgramCacheKey();
  m.customProgramCacheKey = () => schluessel + '|uferlicht-757';
  m.onBeforeCompile = (sh, gl) => {
    grund.call(m, sh, gl);
    sh.uniforms.uUferzeit = UFERZEIT;
    sh.fragmentShader = PARS + sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', /* glsl */`#include <roughnessmap_fragment>
        vec3 uferOrt = cameraPosition - vViewPosition * mat3(viewMatrix);
        vec2 uferRand = abs(uferOrt.xz - vec2(-802.5, 603.)) - vec2(2.4, 3.2);
        float uferHoch = max(uferRand.x, uferRand.y) > 0. ? 9. : uferOrt.y - ${BECKEN_HOEHE.toFixed(5)};
        // Kapillarwasser zieht im Stein einige Zentimeter hoch, je nach Riss verschieden weit.
        float ufersaum = .055 + .03 * sin(uferOrt.x * 9.1 + 2. * sin(uferOrt.z * 6.3)) + .02 * sin(uferOrt.z * 17.);
        // Unter Wasser trägt die gebackene Farbe die Nässe schon.
        float nassstein = (1. - smoothstep(ufersaum * .55, ufersaum + .02, uferHoch)) * smoothstep(-.03, 0., uferHoch);
        diffuseColor.rgb *= mix(1., .52, nassstein);
        roughnessFactor = mix(roughnessFactor, .28, nassstein);`)
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          float ufertief = -uferHoch;
          if (ufertief > 0.) {
            // Der Strahl läuft im Wasser steiler (Brechung 1,333); sein Eintrittspunkt bestimmt das Muster.
            vec3 uferSonne = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
            vec2 ein = uferOrt.xz + uferSonne.xz / 1.333 * ufertief;
            float zugA = ufernetz(ein * 5.2, uUferzeit);
            float netz = .5 * zugA + .5 * min(zugA, ufernetz(mat2(.8, -.6, .6, .8) * ein * 4.3 + 3.7, uUferzeit * .87));
            // Flach unter der Oberfläche bündelt noch nichts, tief unten verschwimmt es wieder.
            float schaerfe = smoothstep(.02, .14, ufertief) * exp(-1.9 * ufertief);
            reflectedLight.directDiffuse *= 1. + schaerfe * (netz / ${NETZMITTEL.toFixed(4)} - 1.);
          }
        #endif`);
  };
}
