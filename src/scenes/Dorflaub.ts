import type { MeshStandardMaterial } from 'three';

/** Dünne Spreiten streuen auch Himmelslicht der Rückseite. 30 % Durchlass
 * als Setzung. Die Summe beider Anteile bleibt eins, Sonne und Schatten
 * kommen unverändert aus dem Lichtdurchgang. */
export function blattlicht(m:MeshStandardMaterial) {
  const vorher=m.onBeforeCompile, key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+'-blattlicht';
  m.onBeforeCompile=function(sh,renderer) {
    vorher.call(this,sh,renderer);
    sh.fragmentShader=sh.fragmentShader.replace('#include <lights_fragment_end>',`
      #if NUM_HEMI_LIGHTS > 0 && defined(RE_IndirectDiffuse)
        vec3 vorn=getHemisphereLightIrradiance(hemisphereLights[0],geometryNormal);
        vec3 hinten=getHemisphereLightIrradiance(hemisphereLights[0],-geometryNormal);
        irradiance+=.30*(hinten-vorn);
      #endif
      #include <lights_fragment_end>`);
  };
  return m;
}
