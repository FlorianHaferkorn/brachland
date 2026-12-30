import { InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, ShaderChunk, type MeshStandardMaterial } from 'three';
import dorf from '../../content/dorfheute.json';
import type { Giebelwuchs } from '../world/dorfteil.js';
import { kartenMaterial } from '../world/efeukarten.js';

/** Dünne Spreiten streuen auch Himmelslicht der Rückseite. 30 % Durchlass
 * als Setzung. Die Summe beider Anteile bleibt eins, Sonne und Schatten
 * kommen unverändert aus dem Lichtdurchgang. */
export function blattlicht(m:MeshStandardMaterial) {
  const vorher=m.onBeforeCompile, key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+'-blattlicht';
  m.onBeforeCompile=function(sh,renderer) {
    vorher.call(this,sh,renderer);
    sh.fragmentShader=sh.fragmentShader.replace('#include <lights_fragment_end>',`
      #if NUM_HEMI_LIGHTS > 0 && defined(RE_IndirectDiffuse)
        vec3 vorn=getHemisphereLightIrradiance(hemisphereLights[0],geometryNormal);
        vec3 hinten=getHemisphereLightIrradiance(hemisphereLights[0],-geometryNormal);
        irradiance+=.30*(hinten-vorn);
      #endif
      #include <lights_fragment_end>`);
  };
  return m;
}


// Durchlass der dünnen Blattfläche nach der Schattenprobe. Das direkte
// Licht wird für jede Lichtquelle auf Vorder- und Rückseite verteilt.
export function gegenlicht(shader:string,anteil:string) {
  const licht=ShaderChunk.lights_fragment_begin.replaceAll('RE_Direct( directLight,',`
    gegenlicht += max(0.,-dot(geometryNormal,directLight.direction))
      * directLight.color * BRDF_Lambert(material.diffuseColor);
    RE_Direct( directLight,`);
  // GEGENLICHT hält die Schattenprobe auch auf Rückseiten offen (sonnenschatten.ts).
  return '#define GEGENLICHT\n'+shader.replace('#include <lights_fragment_begin>',`
    vec3 gegenlicht=vec3(0.);
    ${licht}
    reflectedLight.directDiffuse=mix(reflectedLight.directDiffuse,gegenlicht,${anteil});`);
}

// Ortslicht trifft nur den offenen Himmelsanteil. Wie DORFLICHT in hausmaterial.ts
// kommt das diffuse Streulicht im Straßenraum danach hinzu. Glanz der Wachsschicht
// als breite Himmelsreflexion mit 4 % Reflexionsgrad (Setzung, keine zweite Sonne).
function himmelslicht(shader:string,maske:string) {
  return shader.replace('#include <aomap_fragment>',`
    #include <aomap_fragment>
    #if NUM_HEMI_LIGHTS > 0
      if (${maske}) {
        reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.132,.118,.10);
        vec3 spiegel=reflect(-geometryViewDir,geometryNormal);
        float offen=smoothstep(.70,1.,dot(spiegel,hemisphereLights[0].direction));
        reflectedLight.indirectSpecular+=hemisphereLights[0].skyColor*(.04*RECIPROCAL_PI*offen);
      }
    #endif`);
}

// Der gemeinsame Blattpuffer wird für die Sichtauswahl umsortiert.
// Die beiden Wandebenen kennzeichnen die Blätter von 506 auch danach.
function vordergrund(m:MeshStandardMaterial,felder:Matrix4,ferne:number) {
  const vorher=m.onBeforeCompile, key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+'-giebellicht-'+ferne;
  m.onBeforeCompile=function(sh,renderer) {
    vorher.call(this,sh,renderer);
    sh.uniforms.uFelder={value:felder};
    sh.vertexShader='uniform mat4 uFelder; varying float vGiebel; varying vec2 vSpreite;\n'+sh.vertexShader
      .replace('#include <color_vertex>',`
        #include <color_vertex>
        vSpreite=position.xy+vec2(0.,.5);
        vec4 wand=uFelder*vec4(instanceMatrix[3].xz,0.,1.);
        vGiebel=((wand.x>0. && wand.x<1. && wand.y>0. && wand.y<.25) ||
                 (wand.z>0. && wand.z<1. && wand.w>0. && wand.w<.25)) ? 1. : 0.;
      `);
    sh.fragmentShader='varying float vGiebel; varying vec2 vSpreite;\n'+himmelslicht(gegenlicht(sh.fragmentShader,'.30*vGiebel'),'vGiebel>.5')
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        // Fünf handförmige Hauptadern, mit der Auflösung ausblenden.
        float quer=abs(vSpreite.x);
        float laengs=vSpreite.y-.18;
        float ader=min(quer,min(abs(.64*quer-.77*laengs),abs(.08*quer-.997*laengs)));
        float pixel=max(.01,length(fwidth(vSpreite)));
        diffuseColor.rgb*=1.+vGiebel*.38*(1.-smoothstep(.0,.012+pixel,ader))
          *smoothstep(-.04,.02,laengs)*(1.-smoothstep(.035,.18,pixel));
        if(vGiebel>.5 && smoothstep(${ferne-8}.,${ferne}.,length(vViewPosition)) >
           fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))) discard;
      `);
  };
}

/** D1701 · Vier Atlasfelder in einem Zeichenaufruf. Der Ausschnitt der
 * Laibung und die Wuchsrichtung ändern nur die Texturkoordinaten.
 * Das Laub am Kartenrand läuft vor der Atlasnaht aus. */
export function efeupuffer(ranke:MeshStandardMaterial,ferne:number) {
  const felder=new Matrix4().multiplyScalar(0);
  vordergrund(ranke,felder,ferne);
  const werte=dorf.wuchs.giebelefeu;
  const max=256, geo=new PlaneGeometry(1,1);
  const schnitt=new InstancedBufferAttribute(new Float32Array(max*4),4);
  const drehung=new InstancedBufferAttribute(new Float32Array(max*4),4);
  const quer=new InstancedBufferAttribute(new Float32Array(max*3),3);
  geo.setAttribute('aQuer',quer);
  geo.setAttribute('aSchnitt',schnitt);
  geo.setAttribute('aDrehung',drehung);
  const m=blattlicht(kartenMaterial('efeu',werte.tief));
  const vorher=m.onBeforeCompile, key=m.customProgramCacheKey();
  m.color.setRGB(werte.blattton[0],werte.blattton[1],werte.blattton[2]);
  m.customProgramCacheKey=()=>key+'-giebel-faecher';
  m.onBeforeCompile=function(sh,renderer) {
    vorher.call(this,sh,renderer);
    sh.vertexShader=`
      attribute vec4 aSchnitt, aDrehung;
      attribute vec3 aQuer;
      varying vec2 vQuer;
      varying vec2 vPolster;
    `+sh.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vec2 p=(uv-.5)*aSchnitt.xy+aSchnitt.zw;
      vQuer=vec2(dot(p,aQuer.xy),aQuer.z);
      vPolster=mat2(aDrehung.xy,-aDrehung.y,aDrehung.x)*p;
      vMapUv=.5*(vPolster+.5+aDrehung.zw);
      vNormalMapUv=vMapUv;
    `);
    sh.fragmentShader='varying vec2 vPolster; varying vec2 vQuer;\n'+himmelslicht(gegenlicht(sh.fragmentShader,'.30'),'true')
      .replace('#include <alphatest_fragment>',`
        diffuseColor.a*=1.-smoothstep(.42,.50,length(vPolster));
        // Je weiter vom Trieb, desto mehr fallen die tieferen, dunklen
        // Spreiten weg. Blattgröße und Mittelrippe stammen aus dem Atlas.
        float vor=texture2D(normalMap,vNormalMapUv).a;
        float seitlich=abs(vQuer.x);
        float blatt=sampledDiffuseColor.g+.010*(vor-.25)-vQuer.y-.012*seitlich;
        // Ab etwa 2 cm pro Pixel verwischt das Mip die Blattfarben. Dann
        // übernimmt allmählich der Querschnitt des Triebs die Deckung.
        float fern=smoothstep(.02,.06,length(fwidth(vPolster)));
        if(vQuer.y>0. && mix(blatt,.012*(.8-seitlich),fern)<0.) discard;
        #include <alphatest_fragment>`);
  };
  const netz=new InstancedMesh(geo,m,max), matrix=new Matrix4();
  netz.name='Giebelefeu 506';
  netz.receiveShadow=true;
  netz.count=0;
  netz.visible=false;
  function setze({karten,waende}:Giebelwuchs) {
    felder.multiplyScalar(0);
    for(const [i,{start:[x,z],normal:[nx,nz],laenge:l}] of waende.entries()) {
      // Zeilenpaar je Wand für u/L und den Abstand vor der Wand in m.
      const e=felder.elements,j=2*i;
      e[j]=-nz/l; e[j+4]=nx/l; e[j+12]=(nz*x-nx*z)/l;
      e[j+1]=nx; e[j+5]=nz; e[j+13]=-nx*x-nz*z;
    }
    for(const k of karten) {
      const i=netz.count++, [nx,nz]=k.normal, [x,y,z]=k.ort;
      const b=k.breite,h=k.hoehe;
      netz.setMatrixAt(i,matrix.set(nz*b,0,nx,x, 0,h,0,y, -nx*b,0,nz,z, 0,0,0,1));
      quer.setXYZ(i,k.quer[0]*k.kante,k.quer[1]*k.kante,k.lichtung);
      schnitt.setXYZW(i,b/k.kante,h/k.kante,k.versatz[0]/k.kante,k.versatz[1]/k.kante);
      drehung.setXYZW(i,Math.cos(k.winkel),Math.sin(k.winkel),k.kachel%2,1-Math.floor(k.kachel/2));
    }
    quer.needsUpdate=schnitt.needsUpdate=drehung.needsUpdate=netz.instanceMatrix.needsUpdate=true;
    netz.visible=netz.count>0;
    netz.computeBoundingSphere();
  }
  return {netz,setze};
}
