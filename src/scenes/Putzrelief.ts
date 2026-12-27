/** D1635. Ein Mip-Satz für den Hof. Kein Strahlmarsch auf dem Dach,
 * im Unterputz oder in der Ferne. Die Rissdeckung bleibt gefiltert. */
import * as T from 'three';
import dorf from '../../content/dorfheute.json';
import { POM, pomStrahl } from '../world/hauspom.js';
import { aufbau, KANTE, KACHEL_M, schollenkarte } from '../world/putzbruch.js';

let muster:Uint8Array|undefined;
export function putzkarte() {
  muster??=schollenkarte(dorf.muster.saat);
  const t=new T.DataTexture(muster,KANTE,KANTE);
  t.wrapS=t.wrapT=T.RepeatWrapping;
  t.generateMipmaps=true;
  t.minFilter=T.LinearMipmapLinearFilter;
  t.magFilter=T.LinearFilter;
  t.needsUpdate=true;
  return t;
}

type Shader=Parameters<T.MeshStandardMaterial['onBeforeCompile']>[0];
export function putzrelief(sh:Shader,karte:T.DataTexture,unterputz:T.Texture,block=false) {
  sh.uniforms.uSchollen={value:karte};
  sh.uniforms.uSand={value:unterputz};
  sh.vertexShader='attribute vec4 putz; varying vec4 vPutz;\n'+sh.vertexShader.replace(
    '#include <begin_vertex>', '#include <begin_vertex>\n vPutz=putz;');
  const [breite,hoehe]=aufbau.ziegelRasterM;
  // Den Tangentenraum vor der ersten Farbabtastung bilden, damit
  // Korn, Kalk und Risse denselben Schnittpunkt sehen.
  const vorlauf=`
    #include <normal_fragment_begin>
    vec2 feld=vPutz.xy/${KACHEL_M};
    vec2 gx=dFdx(feld), gy=dFdy(feld);
    float rolle=floor(vPutz.z+.5);
    bool kalk=(rolle>=0. && rolle<1.5) || rolle==4. || rolle==7.;
    vec3 sicht=normalize(vViewPosition)*tbn;
    float gewicht=(1.-smoothstep(5.,10.,length(vViewPosition)))
      *smoothstep(${POM.flachAus},${POM.flachVoll},sicht.z);
    vec2 ort=feld;
    if(kalk && gewicht>.001) ort=schnitt(feld,gx,gy,sicht,gewicht);
    vec2 verschiebung=(ort-feld)*${KACHEL_M};
    vec2 foto=vNormalMapUv+verschiebung/3.2;
  `;
  sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_begin>','')
    .replace('#include <logdepthbuf_fragment>', '#include <logdepthbuf_fragment>\n'+vorlauf)
    .replace('#include <map_fragment>', 'diffuseColor.rgb*=texture2D(map,vMapUv+verschiebung/3.2).rgb;');
  sh.fragmentShader=`
    varying vec4 vPutz;
    uniform sampler2D uSchollen, uSand;
    float scholle(int q, vec2 p, float r, vec2 dx, vec2 dy) {
      return textureGrad(uSchollen,p,dx,dy).r;
    }
    vec2 schnitt(vec2 p0, vec2 dx, vec2 dy, vec3 vt, float w) {
      float meter=${KACHEL_M}, r=0.;
      int q=0;
      ${pomStrahl('scholle',String(POM.tiefe[0]),'return p0;')}
      return .5*(pa+pb);
    }
  `+sh.fragmentShader.replace('#include <normal_fragment_maps>',`
    float eigenschatten=1.;
    if(rolle<-.5) {
      #include <normal_fragment_maps>
    } ${block?'else if(uPutzBereit)':'else'} {
      vec4 relief=textureGrad(uSchollen,ort,gx,gy);
      vec3 korn=texture2D(normalMap,foto).xyz*2.-1.;
      korn.xy*=normalScale;
      vec2 p=ort*${KACHEL_M};
      vec3 sand=texture2D(uSand,p/2.1).rgb;
      if(kalk) {
        float nass=${block?'vNass':'clamp(1.-vColor.g,0.,1.)'};
        float alter=clamp(.17+.62*nass+.25*sin(p.x*3.+p.y)+.31*sand.r,0.,1.);
        korn.xy+=(relief.ba-.502)*1.48*alter;
        float riss=relief.g*alter;
        if(rolle==7.) {
          // w ist der seitliche Abstand in m. Die Sichtbreite wird
          // beim Unterabtasten auf die Pixelfläche verteilt.
          float pixel=max(.0001,fwidth(vPutz.w));
          float halb=clamp(vPutz.z-7.,${aufbau.rissM[0]/2},${aufbau.rissM[1]/2});
          riss=max(riss,clamp(.5+(halb-abs(vPutz.w))/pixel,0.,min(1.,2.*halb/pixel)));
        }
        diffuseColor.rgb*=1.-.79*riss;
        diffuseColor.rgb*=1.+.23*smoothstep(.35,.68,sand.g)*nass;
        if(rolle==1.) diffuseColor.rgb*=vec3(.78,.74,.66);
        if(rolle==4.) {
          float gruen=(1.-smoothstep(.01,.42,p.y))*(.36+.64*alter);
          diffuseColor.rgb*=mix(vec3(.48,.47,.45),vec3(.16,.22,.076),gruen);
        }
        #if NUM_DIR_LIGHTS > 0
          vec3 sonne=directionalLights[0].direction*tbn;
          if(gewicht>.001 && sonne.z>.025) {
            for(int i=1;i<=4;i++) {
              vec3 weg=sonne*(float(i)*.0028);
              float vor=textureGrad(uSchollen,ort+weg.xy/${KACHEL_M},gx,gy).r;
              eigenschatten=min(eigenschatten,1.-gewicht*alter*smoothstep(.03,.24,vor-relief.r-weg.z/.007));
            }
          }
        #endif
      } else {
        vec3 stoff=sand*vec3(1.35,1.20,.99);
        if(rolle==3.) {
          vec2 raster=vec2(${breite},${hoehe});
          vec2 q=p/raster;
          q.x+=.5*mod(floor(q.y),2.);
          float ton=fract(dot(floor(q),vec2(.373,.741)));
          vec2 rand=(.5-abs(fract(q)-.5))*raster;
          float d=min(rand.x,rand.y)+.004*(sand.g-.3);
          float aa=clamp(length(fwidth(p))*.45,.001,.02);
          float ziegel=smoothstep(${aufbau.fugeM/2}-aa,${aufbau.fugeM/2}+aa,d);
          stoff=mix(stoff*.87,vec3(.30,.086,.036)*(.68+.39*ton+1.23*sand.r),ziegel);
          korn.xy+=sign(.5-fract(q))*step(rand,rand.yx)*(.64*ziegel*(1.-ziegel));
        }
        if(rolle==8.) stoff*=.79;
        if(rolle==5. || rolle==6.) stoff=mix(stoff,vec3(.48,.37,.24),.4);
        diffuseColor.rgb=stoff${block?'*vPutz.w':'*vColor.rgb'};
      }
      normal=normalize(tbn*korn);
    }
  `).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
    reflectedLight.directDiffuse*=eigenschatten;
  `);
}
