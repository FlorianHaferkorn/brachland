/** D742: Umriss, Rippen und Farbwechsel des Falllaubs. Die Blattflächen baut `tools/laubstreu.ts`. */
import type * as THREE from 'three';

export function laubumriss(m: THREE.MeshStandardMaterial): void {
  m.defines = { ...m.defines, USE_UV: '' };
  m.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      // Buchenblatt: unter der Mitte am breitesten, zugespitzt, Rand leicht gewellt.
      float quer = vUv.x * 2. - 1.;
      float rand = pow(max(sin(3.14159 * pow(vUv.y, .82)), 0.), .72) * (.95 + .05 * sin(vUv.y * 44.));
      if (abs(quer) > rand) discard;
      // Seitenrippen laufen schräg zur Spitze; feiner als ein Bildpunkt mitteln sie sich aus.
      float lauf = vUv.y * 9. - abs(quer) * 2.6;
      float rippe = smoothstep(.74, .95, abs(fract(lauf) * 2. - 1.)) * (1. - smoothstep(.2, .6, fwidth(lauf)));
      float mitte = 1. - smoothstep(.02, .02 + fwidth(quer) + .03, abs(quer));
      // Nasses altes Buchenlaub wirft noch 3–4 % zurück; der Export kannte auch reines Schwarz.
      diffuseColor.rgb = max(diffuseColor.rgb, vec3(.040, .026, .014));
      diffuseColor.rgb *= .88 + .22 * abs(quer) + .30 * mitte - .22 * rippe;
    `);
  };
  m.customProgramCacheKey = () => 'laubstreu-742';
}
