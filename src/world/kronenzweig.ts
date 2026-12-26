/**
 * D755: Dichte Kronen der Felsmulde. Die Zweigkarten (`tools/laubbueschel/zweigbacken.mjs`) tragen je rund 130 Blätter mit
 * eigener Normale. Licht fällt über die gewölbte Krone ein, das einzelne Blatt glänzt, und der Wind bewegt das Laub.
 */
import { PHYSIK_AKTIV } from '../engine/physik.js';
import { WIND_INSTANZ, mitWindfeld } from './windfeld.js';
import * as THREE from 'three';

/** Gemeinsame Uhr aller Zweigkarten in Sekunden. */
export const KRONENZEIT = { value: 0 };

/** Ausschlag außen in Metern: schwacher Wind, 2 Beaufort bewegt Blätter und dünne Zweige um wenige Zentimeter. */
const WIND = PHYSIK_AKTIV ? /* glsl */`#include <begin_vertex>
#ifdef USE_INSTANCING
  ${WIND_INSTANZ}
  float laubmass = max(length(windMatrix[0].xyz), 1e-6);
  float laubweite = smoothstep(1.5, 6., length(position.xz) * laubmass);
  transformed += windLokal * (.05 * laubweite + .012) / laubmass;
#endif` : /* glsl */`#include <begin_vertex>
#ifdef USE_INSTANCING
  float laubmass = length(instanceMatrix[0].xyz);
  vec3 laubort = position * laubmass;
  float laubphase = dot(instanceMatrix[3].xz, vec2(.37, .53));
  float boe = .6 + .4 * sin(uKronenzeit * .43 + laubphase);
  float laubweite = smoothstep(1.5, 6., length(laubort.xz));
  vec3 schwung = vec3(sin(uKronenzeit * 1.3 + laubphase + laubort.y * .7), .35 * sin(uKronenzeit * 1.9 + laubort.x * 1.1), cos(uKronenzeit * 1.1 + laubort.x * .6)) * .05 * laubweite;
  schwung += vec3(sin(uKronenzeit * 5.3 + dot(laubort, vec3(4.1, 2.3, 3.7))), sin(uKronenzeit * 6.1 + dot(laubort, vec3(2.9, 4.7, 1.9))), sin(uKronenzeit * 4.7 + dot(laubort, vec3(3.1, 1.7, 5.3)))) * .012;
  transformed += schwung * boe / laubmass;
#endif`;

/** Kleine Mipstufen mitteln Lücken und Blätter; ohne Ausgleich fiele fernes Laub unter die Schwelle und die Krone würde licht. */
const DECKUNG = /* glsl */`
  // Jede Karte zeigt einen ganzen Zweig mit 10 cm langen, spitzen Blättern (zweigbacken.mjs), die Ränder enden in Trieben.
  diffuseColor *= texture2D(map, vMapUv);
  vec2 laubtexel = vMapUv * vec2(textureSize(map, 0));
  float laubmip = max(0., .5 * log2(max(dot(dFdx(laubtexel), dFdx(laubtexel)), dot(dFdy(laubtexel), dFdy(laubtexel)))));
  diffuseColor.a *= 1. + .13 * laubmip;
  // Von der Kante gesehen zöge eine Karte Schlieren. Sie blendet aus, die gekreuzten Nachbarn tragen die Krone.
  vec3 laubflaeche = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
  diffuseColor.a *= smoothstep(.20, .50, abs(dot(laubflaeche, normalize(vViewPosition))));`;

export function kronenzweig(m: THREE.MeshStandardMaterial): THREE.MeshDepthMaterial {
  // Sommerlaub wirft rund 5 % Grün zurück; der Scan ist Herbstlaub mit doppelt so hellem Gelbgrün.
  m.color.setRGB(1.58, 1.36, .70);
  // Einzelne Blätter blitzen in der Sonne auf. Mehr Glanz mittelt sich ab 15 m zu grauen Flecken.
  m.roughness = .74;
  if (m.map) { m.map.anisotropy = 8; m.map.needsUpdate = true; }
  m.onBeforeCompile = sh => {
    mitWindfeld(sh);
    sh.uniforms.uKronenzeit = KRONENZEIT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uKronenzeit;')
      .replace('#include <begin_vertex>', WIND);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', DECKUNG)
      // Die Eckennormale zeigt aus der Krone heraus. Sie darf auf der Kartenrückseite nicht umklappen.
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal = normalize(vNormal); nonPerturbedNormal = normal;
        #ifdef USE_NORMALMAP_TANGENTSPACE
          tbn[2] = normal;
        #endif`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          // Sonne durch das Blatt: gelbgrün, nur wo sie hinkommt (directLight trägt nach der Schleife den Schatten).
          float laubgegen = pow(max(dot(-directionalLights[0].direction, geometryViewDir), 0.), 3.);
          float laubdurch = (.05 + .10 * max(-dot(normal, directionalLights[0].direction), 0.) + .09 * laubgegen);
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(.95, 1.05, .45) * (NUM_DIR_LIGHTS == 1 ? directLight.color : directionalLights[0].color) * laubdurch;
        #endif`);
  };
  m.customProgramCacheKey = () => 'kronenzweig-755d';
  const tiefe = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: m.map, alphaTest: m.alphaTest });
  tiefe.onBeforeCompile = sh => {
    if (PHYSIK_AKTIV) {
      mitWindfeld(sh);
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', WIND);
    }
    // Drei von acht Karten werfen Schatten. Alle zusammen schlössen das Dach; im Zielbild fällt die Sonne in Flecken auf Mauer und Boden.
    sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
      vec2 laubkachel = floor(vMapUv * 4.);
      if (fract(.7548777 * laubkachel.x + .5698403 * laubkachel.y) > .38) discard;`);
  };
  tiefe.customProgramCacheKey = () => 'kronenzweig-755b-schatten';
  return tiefe;
}
