/** BRACHLAND — Betonwehr der Überschwemmung (D1780): zeichnet `world/wehrbau.ts` in zwei Zügen, Beton und Stahl. */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Wehrbau } from '../world/wehrbau.js';

const karte = (name: string, farbe = false) => { const t = new THREE.TextureLoader().load(`/material/dorf-1684-${name}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (farbe) t.colorSpace = THREE.SRGBColorSpace; return t; };
const RAUSCHEN = /* glsl */`
float wehrH(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float wehrN(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(wehrH(i),wehrH(i+vec2(1,0)),f.x),mix(wehrH(i+vec2(0,1)),wehrH(i+vec2(1,1)),f.x),f.y); }
`;
/**
 * Verwitterung nach Lage: Schalbretter und Arbeitsfugen, Wasserfahnen unter der Krone, Algen und Kalk in Höhe des Spiegels, Moos auf allem, was
 * waagerecht liegt. Alles grossflächig, kein Mikrorauschen (ADR-0018).
 */
function betonstoff(spiegel: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: karte('concrete_wall_008-Diffuse', true), normalMap: karte('concrete_wall_008-nor_gl'), roughness: .92, color: '#c9c3b2' });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWehr, vWehrN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWehr = (modelMatrix*vec4(position,1.)).xyz; vWehrN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWehr, vWehrN;${RAUSCHEN}`).replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
      float wehrNass;
      { float h = vWehr.y-${spiegel.toFixed(2)}, laengs = abs(vWehrN.x)>.5 ? vWehr.z : vWehr.x, steil = 1.-smoothstep(.45,.8,vWehrN.y);
        float gross = wehrN(vec2(laengs*.35,vWehr.y*.5)+7.); float fahne = wehrN(vec2(laengs*2.3,vWehr.y*.16))*.65+wehrN(vec2(laengs*6.1,vWehr.y*.3))*.35;
        float brett = abs(fract(vWehr.y/.5)-.5), fuge = smoothstep(.485,.5,brett)*steil;
        diffuseColor.rgb *= (.80+.36*gross)*(1.-.22*fuge);
        float lauf = smoothstep(.46,.80,fahne)*smoothstep(.2,.7,wehrN(vec2(laengs*1.1+3.,vWehr.y*.45)))*steil; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.40,.38,.33), lauf*.85);
        float kalk = smoothstep(.70,.86,wehrN(vec2(laengs*1.9+31.,vWehr.y*.35)))*smoothstep(.35,.7,wehrN(vec2(laengs*7.,vWehr.y*1.1)))*steil; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42,.41,.36), kalk*.3);
        float alge = smoothstep(.55+.5*gross,-.1,h)*smoothstep(-5.,-.4,h); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.050,.060,.030), alge*.62);
        float moos = max(smoothstep(.42,.66,wehrN(vWehr.xz*1.3)+.25*wehrN(vWehr.xz*5.))*(1.-steil), smoothstep(.62,.8,fahne)*smoothstep(-.9,.2,h)*(1.-smoothstep(.2,3.2,h))*.8);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075,.092,.030)*(.7+.6*gross), moos*.8);
        wehrNass = clamp(max(lauf*.8, alge),0.,1.); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor,.42,wehrNass);');
  };
  m.customProgramCacheKey = () => 'wehr-beton-1780'; return m;
}
function stahlstoff(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: karte('rusty_metal_shutter-Diffuse', true), roughness: .82, metalness: .15, color: '#8b8074' });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWehr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWehr = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWehr;${RAUSCHEN}`).replace('#include <map_fragment>', '#include <map_fragment>\n float wehrR = wehrN(vec2(vWehr.z*1.1+vWehr.x,vWehr.y*.7)*1.7); diffuseColor.rgb *= mix(vec3(.50,.47,.45),vec3(1.12,.90,.74),wehrR);');
  };
  m.customProgramCacheKey = () => 'wehr-stahl-1780'; return m;
}

export function Wehrbild({ bau, spiegel }: { bau: Wehrbau; spiegel: number }) {
  const gruppe = useMemo(() => {
    const g = new THREE.Group(); g.name = 'Wehrbau';
    for (const [name, geo, stoff] of [['Beton', bau.beton, betonstoff(spiegel)], ['Stahl', bau.stahl, stahlstoff()]] as const) { const n = new THREE.Mesh(geo, stoff); n.name = `Wehr ${name}`; n.castShadow = n.receiveShadow = true; n.matrixAutoUpdate = false; g.add(n); }
    return g;
  }, [bau, spiegel]);
  useEffect(() => () => { for (const n of gruppe.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]) { n.geometry.dispose(); n.material.map?.dispose(); n.material.normalMap?.dispose(); n.material.dispose(); } }, [gruppe]);
  return <primitive object={gruppe} />;
}
