/** D1721. Die vorhandenen Scanlagen der Geländekachel tragen auch den
 * Vorplatz. So teilen sich Böschung, Gras und Tritt dieselben Dreiecke. */
import * as THREE from 'three';
import { mitHauslicht } from './hauslicht.js';
import type { Hauslage } from './hauslage.js';

// Farbsetzung in linearem RGB nach der Wiese am Försterhaus. Der rötliche
// Boden des Sparse-Grass-Scans liefert nur Struktur und keine Eigenfarbe.
// 2 m je Kachel nach assets/HERKUNFT.md, weicher Auslauf außerhalb der 8 m.
const BELAG = /* glsl */ `
{
  vec2 p = vWeltPos.xz - uHausort.xy;
  vec2 ort = vec2(dot(p,uHausort.zw),dot(p,vec2(-uHausort.w,uHausort.z)));
  vec2 rand = abs(ort)-uGrundriss.xy;
  float abstand = length(max(vec2(0.),rand));
  // Nur das Licht läuft innerhalb des letzten Meters aus. Der Belag
  // behält seinen bisherigen Übergang aus Runde 3.
  hausLichtrand = max(hausLichtrand,1.-smoothstep(uGrundriss.z-1.,uGrundriss.z,abstand));
  vec2 scanUV = vWeltPos.xz*.5;
  vec2 dx = dFdx(scanUV), dy = dFdy(scanUV);
  if (abstand < uGrundriss.z+1.5) {
    vec4 gruen = textureGrad(uWieseFarbe,scanUV,dx,dy);
    vec4 kies = textureGrad(uSchuttFarbe,scanUV*2.,dx*2.,dy*2.);
    float d = max(0.,ort.y-uGrundriss.y);
    // Entspricht pfadabstand. Ausgetretene Mitte, ausgefranste Ränder.
    float quer = abs(ort.x-uPfad.x+.12*d*(1.-exp(-d*.5)));
    float streu = .16*(gruen.a-.5)+.22*(kies.a-.5);
    float pfad = step(0.,ort.y)*(1.-smoothstep(-.19,.16,quer-uPfad.y+streu));
    float saum = 1.-smoothstep(-.23,.16,abstand-uGrundriss.w+streu);
    float korn = dot(kies.rgb,vec3(.2126,.7152,.0722));
    float halm = dot(gruen.rgb,vec3(.2126,.7152,.0722));
    #ifdef GRASNARBE
      halm *= 5.;
    #endif
    float trupp = bodenRauschen(vWeltPos.xz*.84);
    vec3 narbe = mix(vec3(.043,.061,.016),vec3(.114,.129,.041),trupp)
              * clamp(.14+1.49*halm+.32*(gruen.a-.5),.26,1.9);
    vec3 splitt = mix(vec3(.135,.12,.093),vec3(.184,.172,.143),saum)
               * clamp(.10+1.80*korn,.32,1.64);
    float offen = max(saum,pfad);
    float anteil = 1.-smoothstep(uGrundriss.z,uGrundriss.z+1.5,abstand);
    diffuseColor.rgb = mix(diffuseColor.rgb,mix(narbe,splitt,offen),anteil);
    vec3 grasN = textureGrad(uWieseNormal,scanUV,dx,dy).xyz*2.-1.;
    vec3 kiesN = textureGrad(uSchuttNormal,scanUV*2.,dx*2.,dy*2.).xyz*2.-1.;
    vec3 belag = scanAufWelt(mix(grasN,kiesN,offen),normalize(vWeltNormal));
    normal = normalize(mix(normal,mat3(viewMatrix)*belag,anteil));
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
