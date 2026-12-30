/** D1635. Zwei gekachelte Scans, in Wandmetern projiziert.
 * HVR = Höhe / Verdeckung / Rauheit, ohne sRGB-Umrechnung. */
import * as T from 'three';
import dorf from '../../content/dorfheute.json';
import { POM, pomStrahl } from '../world/hauspom.js';
import { aufbau, KANTE, KALK_M, KALK_FELD, KALK_HUB, ALT_M, FUGE_ALT } from '../world/putzbruch.js';

// 7 mm Schicht. Mit 5–16 Lagen und drei Halbierungen ist das
// Restintervall entlang der Wand kleiner als ein Texel (2,26 mm).
export const putzSuche={schritteMin:5,schritteMax:16,verfeinerung:3};
export const putzDatei='/material/dorf11/putz.bin';
// Leitung, ort-0 Runde 11. Quotient aus Ziel (123,5 / 109 / 92) und
// Spiel (121 / 122 / 123,5) nach sRGB-Dekodierung, auf gleiches Y normiert.
export const kalkTon=[1.272165,.956578,.652057] as const;
// Korrektur des Himmelslichts nach den ort-0-Proben der Leitung (Runde 12).
export const unterputzTon=[.567,.401,.242] as const;
// Der verputzte Ausschnitt ist heller als die gesamte Aufnahme (Setzung).
export const kalkWert=.90;
export const putzfotos=[
  ...['damaged_plaster','worn_plaster_wall'].flatMap(name=>['diff','nor','hvr'].map(k=>name+'-'+k)),
  'red_brick_plaster_patch_02-diff',
].map(name=>'/material/dorf11/'+name+'.webp');

let schnitt:Promise<Uint8Array>|undefined;
export async function ladePutzhoehen() {
  // Die Node-Prüfwerkzeuge setzen die Adresse erst nach dem Import der Bildpfade.
  const {DORFHEUTE_AN}=await import('../world/dorfheute.js');
  if(!DORFHEUTE_AN) throw Error('Putzhöhen benötigen dorfheute=1');
  return schnitt??=fetch(putzDatei).then(async antwort=>{
    if(!antwort.ok) throw Error(putzDatei+' '+antwort.status);
    const daten=new Uint8Array(await antwort.arrayBuffer());
    if(daten.length!==2*KANTE*KANTE) throw Error('Unvollständige Putzhöhen');
    return daten;
  }).catch(fehler=>{schnitt=undefined;throw fehler;});
}

export function putzmaterial(bilder:T.Texture[],block=false) {
  const [map,normalMap]=bilder;
  for(const [i,t] of bilder.entries()) {
    t.wrapS=t.wrapT=T.RepeatWrapping;
    if(i%3===0) {
      t.colorSpace=T.SRGBColorSpace;
      t.anisotropy=4;
    }
  }
  const m=new T.MeshStandardMaterial({map,normalMap,roughness:.92,metalness:0,vertexColors:!block});
  m.name='putz';
  m.normalScale.setScalar(.85);
  // Die Halle klont Material, behält aber dieselbe Texturinstanz.
  map.addEventListener('dispose',()=>bilder.slice(2).forEach(t=>t.dispose()));
  return m;
}

type Shader=Parameters<T.MeshStandardMaterial['onBeforeCompile']>[0];
export function putzrelief(sh:Shader,bilder:T.Texture[],block=false,pom=true,putztiefe=false) {
  for(const [i,name] of ['uSchollen','uAlt','uAltNormal','uAltHvr','uZiegel'].entries())
    sh.uniforms[name]={value:bilder[i+2]};
  sh.vertexShader='attribute vec4 putz; varying vec4 vPutz;\n'+sh.vertexShader.replace(
    '#include <begin_vertex>', '#include <begin_vertex>\n vPutz=putz;');
  // Das schmale Rissband liegt direkt auf der Wand. Zwei Schritte
  // des 24-Bit-Tiefenpuffers trennen es auch bei 15 m vom Hintergrund.
  if(!block) sh.vertexShader=sh.vertexShader.replace('#include <project_vertex>',`
    #include <project_vertex>
    if(putz.z>=7. && putz.z<7.5) gl_Position.z-=2.4e-7*gl_Position.w;`);
  // Der Höhenversatz bleibt in Wandmetern. Während des kurzen
  // Strahlwegs ist die großräumige Mischmaske örtlich konstant.
  const vorlauf=`
    #include <normal_fragment_begin>
    vec2 feld=vPutz.xy;
    vec2 gx=dFdx(feld), gy=dFdy(feld);
    float rolle=floor(vPutz.z+.5);
    bool kalk=(rolle>=0. && rolle<1.5) || rolle==4. || rolle==7.;

    float altAnteil=clamp(.5+.48*sin(1.13*feld.x+.56*feld.y)+.37*cos(.82*feld.x-1.42*feld.y),0.,1.);
    altAnteil=.16+.68*altAnteil*altAnteil*(3.-2.*altAnteil);
    altAnteil*=smoothstep(${FUGE_ALT.innen},${FUGE_ALT.aussen},abs(fract(altUV(feld).x)-${FUGE_ALT.mitte}));
    vec2 ort=feld;
    ${pom?`
    vec3 sicht=normalize(vViewPosition)*tbn;
    float abstandPutz=length(vViewPosition);
    float gewicht=(1.-smoothstep(5.,8.,abstandPutz))
      *smoothstep(${POM.flachAus},${POM.flachVoll},sicht.z);
    // Ein Versatz unter einem Viertel Bildpunkt rechtfertigt keine Strahlsuche.
    float weg=length(sicht.xy)*${POM.tiefe[0]}*gewicht/max(sicht.z,.05);
    float pixelM=max(.00001,min(length(gx),length(gy)));
    gewicht*=smoothstep(.25,.65,weg/pixelM);
    if(kalk && gewicht>.001${block?' && uPutzBereit':''}) ort=schnitt(feld,gx,gy,sicht,gewicht,altAnteil${putztiefe?',abstandPutz':''});
    ` : ''}
    vec2 verschiebung=ort-feld;
    float eigenschatten=1., verdeckung=1.;
  `;
  sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_begin>','')
    .replace('#include <logdepthbuf_fragment>', '#include <logdepthbuf_fragment>\n'+vorlauf)
    .replace('#include <map_fragment>', '');
  sh.fragmentShader=`
    varying vec4 vPutz;
    uniform sampler2D uSchollen, uAlt, uAltNormal, uAltHvr, uZiegel;
    const float kalkM=${KALK_M}, altM=${ALT_M};
    const mat2 dreh=mat2(${KALK_FELD.cos},-${KALK_FELD.sin},${KALK_FELD.sin},${KALK_FELD.cos});
    vec2 kalkUV(vec2 p,out vec2 seite) {
      const vec2 span=vec2(${KALK_FELD.breite},${KALK_FELD.hoehe});
      vec2 t=2.*fract(dreh*p/(2.*span*kalkM))-1.;
      seite=sign(t);
      return vec2(${KALK_FELD.u},${KALK_FELD.v})+span*abs(t);
    }
    vec2 altUV(vec2 p) {return p/altM+vec2(.37,.61);}
    vec3 hvr(vec2 p,float r,vec2 dx,vec2 dy) {
      vec2 seite;
      vec2 uv=kalkUV(p,seite);
      vec3 h=textureGrad(uSchollen,uv,seite*(dreh*dx)/kalkM,seite*(dreh*dy)/kalkM).rgb;
      h.r=clamp(.5+(h.r-${KALK_HUB.mitte})*${KALK_HUB.faktor},0.,1.);
      if(r<=0.) return h;
      return mix(h,textureGrad(uAltHvr,altUV(p),dx/altM,dy/altM).rgb,r);
    }
    ${pom?`float scholle(int q, vec2 p, float r, vec2 dx, vec2 dy) {
      return hvr(p,r,dx,dy).r;
    }
    vec2 schnitt(vec2 p0, vec2 dx, vec2 dy, vec3 vt, float w,float r${putztiefe?',float putzAbstand':''}) {
      float meter=1.;
      int q=0;
      ${pomStrahl('scholle',String(POM.tiefe[0]),'return p0;',putzSuche,putztiefe)}
      return .5*(pa+pb);
    }` : ''}
  `+sh.fragmentShader.replace('#include <normal_fragment_maps>',`
    if(rolle<-.5) {
      #include <normal_fragment_maps>
    } ${block?'else if(uPutzBereit)':'else'} {
      // Grobputz: nur die feine Körnung aus dem Scan. Die Flecken des
      // Anstrichs sollen sich nicht im freigelegten Mörtel fortsetzen.
      // Setzung: 62 cm je Kachel im sandigen Querschnitt.
      float mass=kalk?1.:3.7;
      vec3 relief=hvr(ort*mass,kalk?altAnteil:0.,gx*mass,gy*mass);
      vec2 seite;
      vec2 uv=kalkUV(ort*mass,seite);
      vec2 dx=seite*(dreh*gx)*(mass/kalkM), dy=seite*(dreh*gy)*(mass/kalkM);
      vec3 anstrich=textureGrad(map,uv,dx,dy).rgb*${kalkWert};
      vec3 korn=textureGrad(normalMap,uv,dx,dy).xyz*2.-1.;
      korn.xy=(korn.xy*seite)*dreh;
      if(kalk && altAnteil>0.) {
        vec2 alt=altUV(ort);
        anstrich=mix(anstrich,textureGrad(uAlt,alt,gx/altM,gy/altM).rgb,altAnteil);
        korn=mix(korn,textureGrad(uAltNormal,alt,gx/altM,gy/altM).xyz*2.-1.,altAnteil);
      }
      korn.xy*=normalScale;
      roughnessFactor=relief.b;
      verdeckung=mix(1.,relief.g,kalk?${dorf.muster.verdeckung.putz}:${dorf.muster.verdeckung.unterputz});
      if(kalk) {
        diffuseColor.rgb*=anstrich*vec3(${kalkTon.join(',')});
        if(rolle==7.) {
          // w in m, Deckung auch bei schmalerem Spalt als Pixelbreite.
          float pixel=max(.0001,fwidth(vPutz.w));
          float halb=clamp(vPutz.z-7.,${aufbau.rissM[0]/2},${aufbau.rissM[1]/2});
          float rand=abs(vPutz.w)-halb;
          float riss=clamp(.5-rand/pixel,0.,min(1.,2.*halb/pixel));
          float lippe=1.-smoothstep(.0,.003+pixel*.5,abs(rand));
          korn.x-=.62*sign(vPutz.w)*lippe;
          diffuseColor.rgb*=(1.-.91*riss)*(1.-.24*lippe);
        }
        if(rolle==1.) diffuseColor.rgb*=vec3(.78,.78,.79);
        if(rolle==4.) {
          // Zement unter demselben Himmel. Algen nur am feuchten Fuß,
          // nach Geländeabstand in m statt nach Höhe über der Torschwelle.
          float gruen=(1.-smoothstep(.0,.15,vPutz.w))*(.36+.64*relief.r);
          diffuseColor.rgb*=mix(vec3(.64,.67,.71),vec3(.29,.41,.19),gruen);
        }
        ${pom?`
        #if NUM_DIR_LIGHTS > 0
          vec3 sonne=directionalLights[0].direction*tbn;
          float schatten=(1.-smoothstep(3.5,5.,abstandPutz));
          if(schatten>.001 && sonne.z>.025) {
            for(int i=1;i<=4;i++) {
              vec3 weg=sonne*(float(i)*.0028);
              float vor=hvr(ort+weg.xy,altAnteil,gx,gy).r;
              eigenschatten=min(eigenschatten,1.-schatten*smoothstep(.03,.24,vor-relief.r-weg.z/${POM.tiefe[0]}));
            }
          }
        #endif` : ''}
      } else {
        // Grobputz im Schnitt. Ziegel liegen hinter Mörtelresten.
        float grau=mix(.63,dot(anstrich,vec3(.2126,.7152,.0722)),.36);
        vec3 stoff=vec3(${unterputzTon.join(',')})*grau;
        if(rolle==3.) {
          vec3 stein=textureGrad(uZiegel,ort/2.5,gx/2.5,gy/2.5).rgb;
          stoff=mix(stein,stoff,.15+.75*smoothstep(.51,.76,relief.r));
        }
        if(rolle==8.) stoff*=.79;
        // Staub und Brocken tragen dieselbe Sandfarbe. Kein Weißaufschlag.
        diffuseColor.rgb=stoff${block?'*vPutz.w':'*vColor.rgb'};
      }
      normal=normalize(tbn*korn);
    }
  `).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
    reflectedLight.directDiffuse*=eigenschatten;
  `).replace('#include <aomap_fragment>',`#include <aomap_fragment>
    reflectedLight.indirectDiffuse*=verdeckung;
  `);
}
