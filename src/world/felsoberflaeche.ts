import * as THREE from 'three';
import { ladeBild } from './bildspeicher.js';

/** Der Nagelfluh an der Biber hat eingebettete Gerölle. Die übrigen Klippen
 * tragen die bestehende Felsaufnahme der Gelände-Palette. Maßangaben in Metern. */
export function felsoberflaeche(art: 'nagelfluh' | 'felsband' | 'lesestein', fernAbsenken = true) {
  const paar = art === 'nagelfluh' ? 'biberstein' : 'fels';
  function lade(kanal: string) {
    const t = ladeBild('/material/' + paar + '-' + kanal + '.webp');
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    if (kanal === 'farbe') t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const m = new THREE.MeshStandardMaterial({
    map: lade('farbe'),
    normalMap: lade('normal'),
    normalScale: new THREE.Vector2().setScalar(art === 'nagelfluh' ? 0.30 : 0.8),
    roughness: 0.93,
    vertexColors: true,
    side: art === 'nagelfluh' ? THREE.DoubleSide : THREE.FrontSide,
  });
  if (art === 'felsband') {
    m.onBeforeCompile = (shader) => {
      // Weltmeter verhindern, dass ein kurzer Findling dieselbe Riesenkörnung wie eine 14-m-Bank bekommt.
      shader.vertexShader = 'attribute vec3 aFelsFlaeche;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
      vec3 felsOrt=(instanceMatrix*vec4(position,1.)).xyz;
      vec3 felsN=normalize(mat3(instanceMatrix)*(aFelsFlaeche/vec3(
        dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),
        dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),
        dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz))));
      vec3 a=abs(felsN);
      vMapUv=(a.y>max(a.x,a.z)?felsOrt.xz:(a.x>a.z?felsOrt.zy:felsOrt.xy))*.65;
      vNormalMapUv=vMapUv;`,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec3 korn=texture2D(map,vMapUv).rgb;
      diffuseColor.rgb*=clamp(.65+2.25*korn,vec3(.69),vec3(1.62));`,
      );
    };
    m.customProgramCacheKey = () => 'gebankter-fels-in-metern';
  }
  if (art === 'lesestein' && fernAbsenken) {
    // Am äußeren Ring sind selbst handgroße Steine nur wenige Pixel breit. Vor dem
    // nächsten Zellwechsel verschwinden sie vollständig im Boden, ohne Alpha-Dither.
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      vec3 fuss=instanceMatrix[3].xyz;
      transformed.y-=1.55*smoothstep(42.,61.,length(cameraPosition.xz-fuss.xz));
      #include <project_vertex>`,
      );
    };
    m.customProgramCacheKey = () => 'lesesteine-fern';
  }
  return m;
}
export function entsorgeFelsoberflaeche(m: THREE.MeshStandardMaterial) {
  m.map?.dispose();
  m.normalMap?.dispose();
  m.dispose();
}
