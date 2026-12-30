import * as THREE from 'three';
import type { Hausblatt } from '../data/schema.js';
import type { Hauslage } from './hauslage.js';

/** D1721. Näherung für fehlende diffuse Rückstrahlung im Freien.
 * Bezugsfläche ist dasselbe matte Material senkrecht zur Sonne. Setzung
 * nach Flo: E_ind / (E_dir + E_ind) = 0,19 in offenem Mittagsschatten.
 * E_dir ist die direkte Normalbestrahlung, kein Wert aus dem Ausgabebild. */
export const SCHATTENANTEIL = .19;
export const STREUFAKTOR = SCHATTENANTEIL/(1-SCHATTENANTEIL);

/** Anteil des oberen Halbraums an einer senkrechten Wand unter einer
 * langen waagerechten Kante. Projektion der sichtbaren Richtungen auf
 * die Wand ergibt eine halbe Ellipse mit Halbachsen 1 und h/hypot(h,d).
 * h = lichte Höhe, d = Resttiefe bis zur Kante, beide in m. */
export function himmelsfenster(h:number,d:number) {
  return d<=0 ? 1 : h<=0 ? 0 : h/Math.hypot(h,d);
}

/** Einmal je Ecke in Hausmetern. Die äußere Sparrenunterkante folgt
 * bau.py. Einzelne Balken und Fugen bleiben in der gebackenen Sicht.
 * Für die Untersicht zählt die vom offenen Boden aus sichtbare Fläche
 * jenseits der Trauflinie (Näherung mit horizontalem Boden). */
export function streulichtAmHaus(b:Hausblatt, ort:THREE.Vector3, traufkante:number) {
  const {x,y,z}=ort, giebel=Math.max(-x,x-b.laenge), seite=Math.abs(z)-b.breite/2;
  // 1 mm Toleranz an der quantisierten Unterkante der Dielen.
  const laube=y<=b.geschoss+.001 && (z>=b.breite/2-b.laube.tiefe || x<=b.laube.tiefe);
  const h=laube ? b.geschoss : traufkante;
  const d=laube ? b.laube.tiefe-Math.max(-x,z-b.breite/2) : b.ueberstand-Math.max(giebel,seite);
  const offen=himmelsfenster(h-y,d);
  const boden=.5*(1-d/Math.hypot(h,d));
  // Setzungen für die Rückstreuung vom Vorplatz und den Anteil des
  // Himmels an der Wand. Die Öffnung gilt für diffuse Strahlung.
  return .48*boden+.5*offen;
}

/** Nach Scan, Haus- und Ortsverdeckung, vor der Tonkurve. Von der
 * Mindestbestrahlung abziehen, was die Fläche bereits erreicht. Damit
 * bleibt der direkte Strahl einschließlich Schattenkarte unangetastet.
 * Unter der Laube und in Fugen weniger Rücklicht. Bei tief stehender
 * Sonne begrenzt der Einfallswinkel auf die Wiese die Rückstrahlung. */
export function mitHauslicht(fragment: string, gewicht: string, sicht = '1.', haus = false, reihe = false) {
  const stelle = 'vec3 totalDiffuse =';
  if (reihe) {
    // Gleicher warmer Rückwurf wie 1017 (hausmaterial.ts, DORFLICHT).
    // Das Vorplatzmodell des Försterhauses hat eine andere freie Horizontlinie.
    // Bei schwindender Sonne auch den Tageslichtanteil absenken.
    return fragment.replace(stelle, `
      #if NUM_DIR_LIGHTS > 0
        float tagHaus = smoothstep(.45,1.65,directionalLights[0].color.r);
        vec3 streuHaus = diffuseColor.rgb * vec3(.132,.118,.10)
          * mix(.54,1.,smoothstep(.0,.68,vHaus.y)) * tagHaus;
        reflectedLight.indirectDiffuse += streuHaus * ao * raumlicht;
      #endif
      ${stelle}`);
  }
  return fragment.replace(stelle, /* glsl */ `
    #if NUM_DIR_LIGHTS > 0
      float hausAnteil = ${gewicht};
      if (hausAnteil > 0.) {
        vec3 sonneHaus = directionalLights[0].direction * mat3(viewMatrix);
        float einfall = smoothstep(0., .5, sonneHaus.y);
        vec3 streuHaus = BRDF_Lambert(material.diffuseContribution) * directionalLights[0].color
          * (${STREUFAKTOR.toFixed(8)} * einfall * mix(.60,1.,${sicht}));
        ${haus ? `#if NUM_HEMI_LIGHTS > 0
          streuHaus += BRDF_Lambert(material.diffuseContribution) * hemisphereLights[0].skyColor
            * (vHausLicht.x * ao);
        #endif
          streuHaus *= vHausLicht.z;` : ''}
        vec3 fehltHaus = streuHaus - reflectedLight.directDiffuse - reflectedLight.indirectDiffuse;
        reflectedLight.indirectDiffuse += hausAnteil * max(vec3(0.), fehltHaus);
      }
    #endif
    ${stelle}`);
}

/** Kies, Wein und Windkarten teilen die radiale Grenze mit dem Boden. */
export function mitSaumlicht(m:THREE.MeshStandardMaterial, l:Hauslage) {
  const vorher=m.onBeforeCompile, key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+'-hauslicht';
  m.onBeforeCompile=(sh,gl)=>{
    vorher.call(m,sh,gl);
    sh.uniforms.uHausort={value:new THREE.Vector4(l.mx,l.mz,Math.cos(l.drehung),-Math.sin(l.drehung))};
    sh.uniforms.uHausRand={value:new THREE.Vector3(l.b.laenge/2,l.b.breite/2,l.b.spiel.umfeld.radiusM)};
    sh.fragmentShader='uniform vec4 uHausort; uniform vec3 uHausRand;\n'+
      mitHauslicht(sh.fragmentShader,'1.-smoothstep(uHausRand.z-1.,uHausRand.z,abstandHaus)')
        .replace('#include <lights_physical_fragment>',`
          vec2 punktHaus = (cameraPosition - vViewPosition * mat3(viewMatrix)).xz - uHausort.xy;
          vec2 ortHaus = vec2(dot(punktHaus,uHausort.zw),dot(punktHaus,vec2(-uHausort.w,uHausort.z)));
          float abstandHaus = length(max(vec2(0.),abs(ortHaus)-uHausRand.xy));
          #include <lights_physical_fragment>`);
  };
}
