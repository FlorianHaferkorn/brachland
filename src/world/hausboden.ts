/** D1721. Die vorhandenen Scanlagen der Geländekachel tragen auch den
 * Vorplatz. So teilen sich Böschung, Gras und Tritt dieselben Dreiecke. */
import * as THREE from 'three';
import { NARBENMITTEL } from './grasfluss.js';
import { mitHauslicht } from './hauslicht.js';
import type { Hauslage } from './hauslage.js';

// Die Weltwiese liefert Grundton und Relief bis zum Kies. Nur die Zeichnung
// der unteren Blattlage verstärken. 2 m je Scan nach assets/HERKUNFT.md.
const BELAG = /* glsl */ `
{
  vec2 p = vWeltPos.xz - uHausort.xy;
  vec2 ort = vec2(dot(p,uHausort.zw),dot(p,vec2(-uHausort.w,uHausort.z)));
  vec2 rand = abs(ort)-uGrundriss.xy;
  float abstand = length(max(vec2(0.),rand));
  hausLichtrand = max(hausLichtrand,1.-smoothstep(uGrundriss.z-1.,uGrundriss.z,abstand));
  vec2 scanUV = vWeltPos.xz*.5;
  vec2 dx = dFdx(scanUV), dy = dFdy(scanUV);
  if (abstand < uGrundriss.z) {
    vec4 gruen = textureGrad(uWieseFarbe,scanUV,dx,dy);
    float anteil = 1.-smoothstep(uGrundriss.z*.625,uGrundriss.z,abstand);
    // Mittel des Scans aus D1539. Kein flächiger Farbauftrag an der Böschung.
    #ifdef GRASNARBE
      float blatt = dot(gruen.rgb,vec3(.2126,.7152,.0722))/dot(vec3(${NARBENMITTEL.join(",")}),vec3(.2126,.7152,.0722));
    #else
      float blatt = 2.*dot(gruen.rgb,vec3(.2126,.7152,.0722));
    #endif
    diffuseColor.rgb *= 1.+.46*anteil*clamp(blatt-1.,-.84,1.35);
    float d = max(0.,ort.y-uGrundriss.y);
    // Entspricht pfadabstand. Ausgetretene Mitte, ausgefranste Ränder.
    float quer = abs(ort.x-uPfad.x+.12*d*(1.-exp(-d*.5)));
    // Kein zweites Paar Schuttproben auf der gesamten Wiese. Der
    // Vorlauf von 40 cm umfasst Streuung und weiche Kante vollständig.
    if (abstand < uGrundriss.w+.40 || (ort.y>=0. && quer < uPfad.y+.40)) {
      vec4 kies = textureGrad(uSchuttFarbe,scanUV*2.,dx*2.,dy*2.);
      float streu = .16*(gruen.a-.5)+.22*(kies.a-.5);
      float pfad = step(0.,ort.y)*(1.-smoothstep(-.19,.16,quer-uPfad.y+streu));
      float saum = 1.-smoothstep(-.23,.16,abstand-uGrundriss.w+streu);
      float korn = dot(kies.rgb,vec3(.2126,.7152,.0722));
      vec3 splitt = mix(vec3(.135,.12,.093),vec3(.184,.172,.143),saum)
                 * clamp(.10+1.80*korn,.32,1.64);
      float offen = max(saum,pfad)*hausLichtrand;
      diffuseColor.rgb = mix(diffuseColor.rgb,splitt,offen);
      vec3 kiesN = textureGrad(uSchuttNormal,scanUV*2.,dx*2.,dy*2.).xyz*2.-1.;
      vec3 belag = scanAufWelt(kiesN,normalize(vWeltNormal));
      normal = normalize(mix(normal,mat3(viewMatrix)*belag,offen));
    }
  }
}
`;

export function hausboden(lagen:readonly Hauslage[]) {
  return (material:THREE.MeshStandardMaterial)=>{
    const vorher=material.onBeforeCompile, key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+'-hausboden-'+lagen.length;
    material.onBeforeCompile=(sh,gl)=>{
      vorher.call(material,sh,gl);
      sh.fragmentShader=mitHauslicht(sh.fragmentShader,'hausLichtrand')
        .replace('#include <lights_physical_fragment>', 'float hausLichtrand = 0.;\n#include <lights_physical_fragment>');
      for(const [i,l] of lagen.entries()) {
        const {b}=l, umfeld=b.spiel.umfeld;
        sh.uniforms['uHausort'+i]={value:new THREE.Vector4(l.mx,l.mz,Math.cos(l.drehung),-Math.sin(l.drehung))};
        sh.uniforms['uGrundriss'+i]={value:new THREE.Vector4(b.laenge/2,b.breite/2,umfeld.radiusM,b.spiel.saum.breiteM)};
        sh.uniforms['uPfad'+i]={value:new THREE.Vector2(b.tuer.x-b.laenge/2,umfeld.pfadM/2)};
        const belag=BELAG.replace(/uHausort|uGrundriss|uPfad/g,name=>name+i);
        sh.fragmentShader=`uniform vec4 uHausort${i}, uGrundriss${i}; uniform vec2 uPfad${i};\n`+
          sh.fragmentShader.replace('#include <lights_physical_fragment>',belag+'\n#include <lights_physical_fragment>');
      }
    };
  };
}
