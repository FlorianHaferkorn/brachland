/** D1721. Die vorhandenen Scanlagen der Geländekachel tragen auch den
 * Vorplatz. So teilen sich Böschung, Gras und Tritt dieselben Dreiecke. */
import * as THREE from 'three';
import { mitHauslicht } from './hauslicht.js';
import type { Hauslage } from './hauslage.js';

// Dieselbe untere Blattlage wie D1461. Ablösung der alten Erd- und
// Schuttmischung auf der gesamten Böschung. 2 m nach assets/HERKUNFT.md.
const belagAmHaus = (garten:boolean) => /* glsl */ `
{
  vec2 p = vWeltPos.xz - uHausort.xy;
  vec2 ort = vec2(dot(p,uHausort.zw),dot(p,vec2(-uHausort.w,uHausort.z)));
  vec2 rand = abs(ort)-uGrundriss.xy;
  float abstand = length(max(vec2(0.),rand));
  hausLichtrand = max(hausLichtrand,1.-smoothstep(uGrundriss.z-1.,uGrundriss.z,abstand));
  vec2 scanUV = vWeltPos.xz*.5;
  vec2 dx = dFdx(scanUV), dy = dFdy(scanUV);
  if (abstand < uGrundriss.z+1.) {
    vec4 gruen = textureGrad(uWieseFarbe,scanUV,dx,dy);
    float anteil = 1.-smoothstep(uGrundriss.z,uGrundriss.z+1.,abstand);
    #ifdef GRASNARBE
      float trieb = dot(gruen.rgb,vec3(4.));
    #else
      float trieb = dot(gruen.rgb,vec3(.3,.59,.11));
    #endif
    vec3 decke = mix(vec3(.052,.064,.022),vec3(.150,.158,.060),smoothstep(.12,.8,trieb));
    diffuseColor.rgb = mix(diffuseColor.rgb,decke,anteil);
    vec3 grasN = textureGrad(uWieseNormal,scanUV,dx,dy).xyz*2.-1.;
    vec3 hang = scanAufWelt(grasN,normalize(vWeltNormal));
    normal = normalize(mix(normal,mat3(viewMatrix)*hang,anteil));
    float d = max(0.,ort.y-uGrundriss.y);
    // Entspricht pfadabstand. Ausgetretene Mitte, ausgefranste Ränder.
    float quer = abs(ort.x-uPfad.x+.12*d*(1.-exp(-d*.5)));
    // Kein zweites Paar Schuttproben auf der gesamten Wiese. Der
    // Vorlauf von 40 cm umfasst Streuung und weiche Kante vollständig.
    if (abstand < uGrundriss.w+.40 || (ort.y>=0. && quer < uPfad.y+.40)) {
      vec4 kies = textureGrad(uSchuttFarbe,scanUV*2.,dx*2.,dy*2.);
      float streu = .16*(gruen.a-.5)+.22*(kies.a-.5);
      float pfad = step(0.,ort.y)*(1.-smoothstep(-.19,.16,quer-uPfad.y+streu));
      float saum = ${garten ? '0.' : `step(uGrundriss.y,ort.y)*step(abs(ort.x),uGrundriss.x)
        *(1.-smoothstep(-.23,.16,abstand-uGrundriss.w+streu))`};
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
  // Am verlassenen Reihenende bleibt nur der Trittpfad frei. Die
  // Schatten der Gehölze erhalten keinen Lichtzuschlag vom Försterhof.
  const garten=lagen.length===1 && lagen[0].b.spiel.name==='reihe-1018' && 'reihenbau' in lagen[0].b;
  return (material:THREE.MeshStandardMaterial)=>{
    const vorher=material.onBeforeCompile, key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+'-hausboden-'+lagen.length+(garten ? '-garten' : '');
    material.onBeforeCompile=(sh,gl)=>{
      vorher.call(material,sh,gl);
      sh.fragmentShader=(garten ? sh.fragmentShader : mitHauslicht(sh.fragmentShader,'hausLichtrand'))
        .replace('#include <lights_physical_fragment>', 'float hausLichtrand = 0.;\n#include <lights_physical_fragment>');
      for(const [i,l] of lagen.entries()) {
        const {b}=l, umfeld=b.spiel.umfeld;
        sh.uniforms['uHausort'+i]={value:new THREE.Vector4(l.mx,l.mz,Math.cos(l.drehung),-Math.sin(l.drehung))};
        sh.uniforms['uGrundriss'+i]={value:new THREE.Vector4(b.laenge/2,b.breite/2,umfeld.radiusM,b.spiel.saum.breiteM)};
        sh.uniforms['uPfad'+i]={value:new THREE.Vector2(b.tuer.x-b.laenge/2,umfeld.pfadM/2)};
        const belag=belagAmHaus(garten).replace(/uHausort|uGrundriss|uPfad/g,name=>name+i);
        sh.fragmentShader=`uniform vec4 uHausort${i}, uGrundriss${i}; uniform vec2 uPfad${i};\n`+
          sh.fragmentShader.replace('#include <lights_physical_fragment>',belag+'\n#include <lights_physical_fragment>');
      }
    };
  };
}
