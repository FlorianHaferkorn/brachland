/**
 * D769: grobes, verwittertes Gewebe über dem Jackenbild der feinen Brachgängerin. Das Jackenbild löst rund 1 mm je Bildpunkt
 * auf, ein Faden misst 1,25 mm. Deshalb liegt das Gewebe als kleine Kachel (12 cm) im AO-Platz des Modells auf eigener
 * UV-Spur: Rot = Fadenhöhe, Grün = Wolken der Verwitterung. `tools/heldfein.mjs` erzeugt beides.
 */
import * as THREE from 'three';

/** Legt das Gewebe auf ein Material mit AO-Karte. Baut auf dem vorhandenen Shaderumbau auf, wiederholte Aufrufe ändern nichts. */
export function webShader(mat: THREE.MeshStandardMaterial): void {
  if (mat.userData.webstoff || !mat.aoMap) return;
  mat.userData.webstoff = true;
  mat.aoMap.wrapS = mat.aoMap.wrapT = THREE.RepeatWrapping;
  mat.aoMap.anisotropy = 4;
  const vorher = mat.onBeforeCompile, schluessel = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, renderer) => {
    vorher.call(mat, sh, renderer);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        vec2 webort = vAoMapUv, web = texture2D(aoMap, webort).rg;
        // D1403: Unter rund acht Bildpunkten läuft es aus, unter vier je Faden (96 je Kachel) flimmert das Gewebe als Streifenmuster, zuerst auf schräg gesehenen Flächen.
        float fadenfein = 1. - smoothstep(.12, .28, 96. * max(length(dFdx(webort)), length(dFdy(webort))));
        web.r = mix(.5, web.r, fadenfein);
        // Zweite, weit grössere Lage der Wolken: Die Kachel wiederholt sich sonst sichtbar.
        float alt = smoothstep(.40, .68, .45 * web.g + .55 * texture2D(aoMap, webort * .23 + .37).g);
        diffuseColor.rgb *= mix(.52, 1.48, web.r) * mix(.86, 1.08, alt);
        // Abrieb: Wo der Stoff alt ist, verlieren die Fadenkuppen Farbe und stauben ein.
        float kuppe = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
        diffuseColor.rgb = mix(diffuseColor.rgb, (1.25 * kuppe + .012) * vec3(1.12, 1., .8), .55 * alt * smoothstep(.45, .85, web.r));
        roughnessFactor = max(roughnessFactor, .86 + .1 * alt);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // Relief aus der Fadenhöhe. In der Ferne mittelt die Verkleinerungsstufe sie weg, das Relief verschwindet von selbst.
          vec2 hoehe = vec2(texture2D(aoMap, webort + dFdx(webort)).r, texture2D(aoMap, webort + dFdy(webort)).r) - texture2D(aoMap, webort).r;
          vec3 dxWeb = dFdx(-vViewPosition), dyWeb = dFdy(-vViewPosition), rxWeb = cross(dyWeb, normal), ryWeb = cross(normal, dxWeb);
          float detWeb = dot(dxWeb, rxWeb) * faceDirection;
          vec3 hang = fadenfein * .00028 * sign(detWeb) * (hoehe.x * rxWeb + hoehe.y * ryWeb) / max(abs(detWeb), 1e-10);
          normal = normalize(normal - hang * (.6 / max(.6, length(hang))));
        }`)
      .replace('#include <aomap_fragment>', '');
  };
  mat.customProgramCacheKey = () => schluessel + '-webstoff-v2';
  mat.needsUpdate = true;
}
