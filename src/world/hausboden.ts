/** D1721. Die vorhandenen Scanlagen der Geländekachel tragen auch den
 * Vorplatz. So teilen sich Böschung, Gras und Tritt dieselben Dreiecke. */
import * as THREE from 'three';
import { mitHauslicht } from './hauslicht.js';
import { ORTSWIESE } from './milbingerlicht.js';
import type { Hauslage } from './hauslage.js';
import type { Hauswiese } from '../data/schema.js';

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

/** D1765. Boden der Blender-Szene (`foerstervorlage.bodenstoff`) im Wiesenfeld: Gras und Laub in weichen Flecken, Kies unter der
 * Traufe. Die Scans der Region liefern das Korn, die Vorlage die mittlere Farbe.
 * Unter den Halmen kommt nur ein Teil von Himmel und Sonne an (Näherung, die Halme werfen im Spiel keinen eigenen Schatten). */
const wiesenboden=/* glsl */ `
{
  vec2 p = vWeltPos.xz - uHausort.xy;
  vec2 ort = vec2(dot(p,uHausort.zw),dot(p,vec2(-uHausort.w,uHausort.z)));
  vec2 ab = vec2(ort.x+uGrundriss.x,ort.y);
  vec2 innen = min(ab-uWieseFeld.xz,uWieseFeld.yw-ab);
  float feld = smoothstep(0.,uWieseRand,min(innen.x,innen.y));
  vec2 dx = dFdx(vWeltPos.xz), dy = dFdy(vWeltPos.xz);
  if (feld > 0.) {
    vec4 gruen = textureGrad(uWieseFarbe,vWeltPos.xz*.5,dx*.5,dy*.5);
    vec4 kies = textureGrad(uSchuttFarbe,vWeltPos.xz,dx,dy);
    #ifdef GRASNARBE
      float trieb = clamp(dot(gruen.rgb,vec3(4.)),0.,1.);
    #else
      float trieb = dot(gruen.rgb,vec3(.3,.59,.11));
    #endif
    float wolke = .5+.25*(sin(ab.x*1.31+1.7*sin(ab.y*.83))+sin(ab.y*1.57+1.3*sin(ab.x*.71+2.)));
    float fleck = .5+.25*(sin(ab.x*.62+1.9*sin(ab.y*.47+1.))+sin(ab.y*.74+1.6*sin(ab.x*.39)));
    vec3 grund = mix(uWieseGras,uWieseLaub,smoothstep(.35,.65,fleck+.3*(gruen.a-.5)))*mix(.55,1.45,trieb);
    float rausch = clamp(wolke+.35*(kies.a-.5),0.,1.)*1.1;
    vec2 r = abs(ort)-uGrundriss.xy;
    float hof = 1.-smoothstep(1.35,2.05,max(r.x,r.y)+rausch);
    // Trittpfad von der Tür zum Weg, Verlauf wie pfadabstand.
    float vorn = max(0.,r.y);
    float quer = abs(ort.x-uPfad.x+.12*vorn*(1.-exp(-vorn*.5)));
    float pfad = step(0.,ort.y)*(1.-smoothstep(-.22,.18,quer-uPfad.y+.3*(rausch-.55)));
    float offen = max(hof,pfad);
    vec3 splitt = uWieseKies*clamp(.10+1.80*dot(kies.rgb,vec3(.2126,.7152,.0722)),.32,1.64);
    diffuseColor.rgb = mix(diffuseColor.rgb,mix(grund,splitt,offen),feld);
    vec3 grasN = textureGrad(uWieseNormal,vWeltPos.xz*.5,dx*.5,dy*.5).xyz*2.-1.;
    vec3 kiesN = textureGrad(uSchuttNormal,vWeltPos.xz,dx,dy).xyz*2.-1.;
    vec3 belag = scanAufWelt(mix(grasN,kiesN,offen),normalize(vWeltNormal));
    normal = normalize(mix(normal,mat3(viewMatrix)*belag,feld));
    hausLichtrand *= 1.-feld;
    vec2 tief = mix(uWieseTief,vec2(1.),offen);
    unterGras[0] = mix(unterGras[0],vec3(tief.x),feld);
    unterGras[1] = mix(unterGras[1],vec3(tief.y),feld);
  }
}
`;

export function hausboden(lagen:readonly Hauslage[],wiese:(l:Hauslage)=>Hauswiese|undefined=()=>undefined) {
  // Am verlassenen Reihenende bleibt nur der Trittpfad frei. Die
  // Schatten der Gehölze erhalten keinen Lichtzuschlag vom Försterhof.
  const garten=lagen.length===1 && lagen[0].b.spiel.name==='reihe-1018' && 'reihenbau' in lagen[0].b;
  return (material:THREE.MeshStandardMaterial)=>{
    const vorher=material.onBeforeCompile, key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+'-hausboden-'+lagen.length+(garten ? '-garten' : '')+lagen.map(l=>wiese(l) ? 'w' : '').join('');
    material.onBeforeCompile=(sh,gl)=>{
      vorher.call(material,sh,gl);
      sh.fragmentShader=(garten ? sh.fragmentShader : mitHauslicht(sh.fragmentShader,'hausLichtrand'))
        .replace('#include <lights_physical_fragment>', 'float hausLichtrand = 0.;\n#include <lights_physical_fragment>');
      if(lagen.some(wiese)) sh.fragmentShader=sh.fragmentShader
        .replace('#include <lights_physical_fragment>','vec3 unterGras[2]; unterGras[0] = unterGras[1] = uOrtswiese;\n#include <lights_physical_fragment>')
        .replace('vec3 totalDiffuse =',`reflectedLight.indirectDiffuse *= unterGras[0];
          reflectedLight.directDiffuse *= unterGras[1];
          vec3 totalDiffuse =`);
      if(lagen.some(wiese)) {
        sh.uniforms.uOrtswiese=ORTSWIESE;
        sh.fragmentShader='uniform vec3 uOrtswiese;\n'+sh.fragmentShader;
      }
      for(const [i,l] of lagen.entries()) {
        const {b}=l, umfeld=b.spiel.umfeld;
        sh.uniforms['uHausort'+i]={value:new THREE.Vector4(l.mx,l.mz,Math.cos(l.drehung),-Math.sin(l.drehung))};
        sh.uniforms['uGrundriss'+i]={value:new THREE.Vector4(b.laenge/2,b.breite/2,umfeld.radiusM,b.spiel.saum.breiteM)};
        sh.uniforms['uPfad'+i]={value:new THREE.Vector2(b.tuer.x-b.laenge/2,umfeld.pfadM/2)};
        let belag=belagAmHaus(garten);
        const w=wiese(l);
        if(w) {
          sh.uniforms['uWieseFeld'+i]={value:new THREE.Vector4(...w.feldM)};
          sh.uniforms['uWieseRand'+i]={value:w.randM};
          sh.uniforms['uWieseTief'+i]={value:new THREE.Vector2(...w.boden.unterGras)};
          for(const [name,ton] of [['Gras',w.boden.gras],['Laub',w.boden.laub],['Kies',w.boden.kies]] as const)
            sh.uniforms['uWiese'+name+i]={value:new THREE.Vector3(...ton)};
          sh.fragmentShader=`uniform vec4 uWieseFeld${i}; uniform vec2 uWieseTief${i}; uniform float uWieseRand${i};
uniform vec3 uWieseGras${i}, uWieseLaub${i}, uWieseKies${i};\n`+sh.fragmentShader;
          belag+=wiesenboden;
        }
        belag=belag.replace(/uHausort|uGrundriss|uPfad|uWiese(?:Feld|Rand|Tief|Gras|Laub|Kies)/g,name=>name+i);
        sh.fragmentShader=`uniform vec4 uHausort${i}, uGrundriss${i}; uniform vec2 uPfad${i};\n`+
          sh.fragmentShader.replace('#include <lights_physical_fragment>',belag+'\n#include <lights_physical_fragment>');
      }
    };
  };
}
