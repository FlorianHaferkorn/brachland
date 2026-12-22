/** D565: zwei trilinear gefilterte Lichtfelder pro Ort. Die Sonne bleibt beweglich. */
import { useMemo } from 'react';
import * as THREE from 'three';
import { useLoader } from '@react-three/fiber';
import type { Bauwerk } from './bauwerke.js';

import { dekodiereOrtlicht, type Lichtfeld } from './regionslicht.js';

class Lichtlader extends THREE.Loader<Lichtfeld> {
  load(url: string, fertig: (licht: Lichtfeld) => void, fortschritt?: (e: ProgressEvent) => void, fehler?: (e: unknown) => void) {
    new THREE.FileLoader(this.manager).setResponseType('arraybuffer').load(url, daten => {
      try { fertig(dekodiereOrtlicht(daten as ArrayBuffer)); }
      catch (e) { fehler?.(e); }
    }, fortschritt, fehler);
  }
}

const aktiv = typeof location === 'undefined' || new URLSearchParams(location.search).get('ortlicht') !== '0';
export function useOrtlicht(b: Bauwerk, hoehe: number) {
  const [feld] = useLoader(Lichtlader, aktiv && b.ortlicht
    ? [`/${b.ordner}/${b.name}-ortlicht.bin?v=${b.ortlicht}`] : []);
  return useMemo(() => feld && ((material: THREE.MeshStandardMaterial, art: 'fest' | 'blatt' | 'krone' = 'fest') => {
    const vorher = material.onBeforeCompile;
    const schluessel = material.customProgramCacheKey();
    material.customProgramCacheKey = () => schluessel + '-ortlicht-' + art;
    material.onBeforeCompile = (sh, renderer) => {
      vorher.call(material, sh, renderer);
      sh.uniforms.uLichtStart = { value: feld.start.clone().add(new THREE.Vector3(b.ursprung.x, hoehe, b.ursprung.z)) };
      sh.uniforms.uLichtSchritt = { value: feld.schritt };
      sh.uniforms.uLichtMasse = { value: feld.masse };
      sh.uniforms.uLichtSonne = { value: feld.sonne };
      sh.uniforms.uLichtHimmel = { value: feld.himmel };
      sh.uniforms.uLichtReflex = { value: feld.reflex };
      sh.fragmentShader = `
        uniform highp sampler3D uLichtHimmel, uLichtReflex;
        uniform vec3 uLichtStart, uLichtMasse, uLichtSonne;
        uniform float uLichtSchritt;
      ` + sh.fragmentShader.replace('#include <aomap_fragment>', `
        // Etwas vor der Oberfläche messen, damit Proben im Mauerinneren
        // und unter der Erde den sichtbaren Rand nicht schwarz färben.
        vec3 ortNormal = inverseTransformDirection( nonPerturbedNormal, viewMatrix );
        vec3 ortP = (cameraPosition - uLichtStart - vViewPosition * mat3(viewMatrix)) / uLichtSchritt + ${art === 'fest' ? '.74 * ortNormal' : 'vec3(0., .18, 0.)'};
        vec3 ortRand = min(ortP, uLichtMasse - ortP);
        float ortAnteil = smoothstep(.5, 3., min(min(ortRand.x, ortRand.y), ortRand.z));
        vec3 ortUv = ortP / uLichtMasse;
        vec4 ortHimmel = texture(uLichtHimmel, ortUv);
        vec3 streulicht = reflectedLight.indirectDiffuse * (ortHimmel.a + .5 * ortHimmel.rgb);
        #if NUM_DIR_LIGHTS > 0
          vec3 richtung = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
          float passt = smoothstep(.85, .998, dot(richtung, uLichtSonne));
          vec4 ortReflex = texture(uLichtReflex, ortUv);
          ${art === 'krone' ? `
            // Eine Büschelkarte fasst viele Blätter zusammen. In tieferen Lagen
            // erreicht sie weniger Gegenlicht durch die davorliegenden Blätter.
            reflectedLight.directDiffuse *= 1. - ortAnteil * passt * .64 * ortReflex.a;
          ` : ''}
          streulicht += BRDF_Lambert(diffuseColor.rgb) * directionalLights[0].color
            * ortReflex.rgb * (.5 * passt);
        #endif
        reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, streulicht, ortAnteil);
        reflectedLight.indirectSpecular *= mix(1., ortHimmel.a, .75 * ortAnteil);
        #include <aomap_fragment>
      `);
    };
  }), [feld, b, hoehe]);
}
