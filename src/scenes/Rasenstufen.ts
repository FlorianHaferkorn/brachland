/** D1635. Ein Instanzpuffer je Entfernung. Die Standortdaten bleiben
 * beim Gehen auf der GPU, nur die Auswahl der Rasenstücke wandert mit. */
import * as T from 'three';
import dorf from '../../content/dorfheute.json';
import { PHYSIK_AKTIV } from '../engine/physik.js';
import { halmstreifen, rasenfeld } from '../world/dorfrasen.js';
import { mitWindfeld, WIND_GLSL } from '../world/windfeld.js';
import { mitKameralaub } from '../world/kameralaub.js';

const { halme, wechselM } = dorf.muster.wiese.rasen;
const grenzen = (i:number,teil:'anfang'|'ende'|'ganz') => {
  const [a,b]=wechselM[i], mitte=(a+b)/2;
  return [teil==='ende'?mitte:a,teil==='anfang'?mitte:b].map(m=>m.toFixed(2)).join(',');
};

function streifen(stufe:number) {
  const netz=new T.BufferGeometry(), profil=halmstreifen(stufe);
  const ort:number[]=[], farbe:number[]=[], blatt:number[]=[], index:number[]=[];
  for(let i=0;i<halme[stufe];i++) {
    const j=ort.length/3;
    for(const [b,h,a] of profil) {
      ort.push(b,h,a);
      blatt.push(i);
      // Lineare Reflexion, am Bild gegen das Zielbild eingestellt (Leitung, 27.12.2026). Der Fuß behält die
      // halbe Helligkeit, dunklere Füße standen auf Abstand als schwarze Punkte in der Fläche.
      const f=.5+.5*h;
      farbe.push(.205*f,.275*f,.055*f);
    }
    for(let k=j;k<j+profil.length-2;k++) {
      if(k%2===j%2) index.push(k,k+1,k+2);
      else index.push(k+1,k,k+2);
    }
  }
  netz.setIndex(index);
  netz.setAttribute('position',new T.Float32BufferAttribute(ort,3));
  netz.setAttribute('color',new T.Float32BufferAttribute(farbe,3));
  netz.setAttribute('blatt',new T.Float32BufferAttribute(blatt,1));
  return netz;
}

function halmlicht(stufe:number, feld:T.DataTexture, zeit:{value:number}) {
  const m=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  m.customProgramCacheKey=()=>'dorfrasen14-'+stufe;
  m.onBeforeCompile=shader=>{
    mitWindfeld(shader);
    shader.uniforms.uZeit=zeit;
    shader.uniforms.uWurzeln={value:feld};
    const kopf='varying float vSpitze;\n';
    shader.vertexShader=kopf+'uniform float uZeit; uniform highp sampler2D uWurzeln; attribute float blatt;\n'+shader.vertexShader
      .replace('#include <color_vertex>',`
        ivec2 adresse = ivec2(int(blatt)*2,int(instanceColor.r));
        vec4 fuss = texelFetch(uWurzeln,adresse,0);
        vec3 wurzel = instanceMatrix[3].xyz + fuss.xyz;
        float abstand = distance(wurzel,cameraPosition);
        // Durchgehende Halme erreichen in der Folgestufe erst volle Höhe.
        // Dann geht ihre alte Form zurück. Sonst halbiert sich die Silhouette.
        float anteil = 1. - smoothstep(${grenzen(stufe,'ganz')},abstand);
        ${stufe<2 ? `if (blatt < ${halme[stufe+1]}.0) anteil = 1. - smoothstep(${grenzen(stufe,'ende')},abstand);` : ''}
        ${stufe ? `anteil *= smoothstep(${grenzen(stufe-1,'anfang')},abstand);` : ''}
        if (fuss.w <= 0. || anteil <= 0.) { gl_Position = vec4(2.,2.,2.,1.); return; }
        vec4 trieb = texelFetch(uWurzeln,adresse+ivec2(1,0),0);
        vSpitze = position.y;
        vColor = vec4(color * vec3(1.+.4*trieb.w,1.-.09*trieb.w,1.+.08*trieb.w),1.);
      `)
      .replace('#include <beginnormal_vertex>',`
        vec2 hang = instanceColor.gb;
        vec3 objectNormal = normalize(vec3(-hang.x,1.,-hang.y)+.22*vec3(trieb.x,0.,trieb.y));
      `)
      .replace('#include <begin_vertex>',`
        float h = fuss.w * position.y * anteil;
        vec2 quer = vec2(-trieb.y,trieb.x)*position.x;
        vec2 versatz = quer + trieb.xy * (trieb.z * position.z * anteil);
        float boe = ${PHYSIK_AKTIV ? 'windlast(wurzel.xz)' : '.5+.5*sin(dot(wurzel.xz,'+WIND_GLSL+')*.34-uZeit*1.4)'};
        vec2 wind = ${WIND_GLSL} * (.352 * boe * h*h);
        versatz += wind;
        vec3 transformed = fuss.xyz + vec3(versatz.x,h+dot(quer,hang),versatz.y);
      `);
    shader.fragmentShader=kopf+shader.fragmentShader
      .replace('#include <normal_fragment_maps>','normal *= faceDirection;')
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          float gegen = max(0.,dot(-normalize(vViewPosition),directionalLights[0].direction));
          reflectedLight.directDiffuse *= 1. + vec3(.92,.84,.35)*gegen*gegen*vSpitze;
        #endif`);
  };
  mitKameralaub(m);
  return m;
}

export function baueRasen({stuecke,daten}:ReturnType<typeof rasenfeld>,zeit:{value:number}) {
  const gruppe=new T.Group();
  const feld=new T.DataTexture(daten,2*halme[0],stuecke.length,T.RGBAFormat,T.FloatType);
  feld.needsUpdate=true;
  const stufen=halme.map((_,i)=>{
    const n=new T.InstancedMesh(streifen(i),halmlicht(i,feld,zeit),stuecke.length);
    n.name=['RasenNah','RasenMittel','RasenFern'][i];
    n.castShadow=false; n.receiveShadow=true; n.frustumCulled=false;
    n.instanceMatrix.setUsage(T.DynamicDrawUsage);
    // Zeile der Wurzelkarte und Geländeneigung in X und Z.
    n.instanceColor=new T.InstancedBufferAttribute(new Float32Array(stuecke.length*3),3).setUsage(T.DynamicDrawUsage);
    n.count=0;
    gruppe.add(n);
    return {n,ab:i?wechselM[i-1][0]:0,bis:wechselM[i][1],zahl:0,neu:false};
  });
  const matrix=new T.Matrix4(),sicht=new T.Frustum(),kugel=new T.Sphere(),zuletzt=new T.Matrix4();
  const {mitte,radienM}=dorf.muster.wiese;
  const reichweite=(Math.max(...radienM)+wechselM[2][1]+1)**2;
  return {gruppe,sichte(kamera:T.Camera) {
    const k=kamera.position;
    gruppe.visible=(k.x-mitte[0])**2+(k.z-mitte[1])**2<reichweite;
    if(!gruppe.visible) return;
    matrix.multiplyMatrices(kamera.projectionMatrix,kamera.matrixWorldInverse);
    if(zuletzt.equals(matrix)) return;
    zuletzt.copy(matrix);
    sicht.setFromProjectionMatrix(matrix);
    for(const stufe of stufen) { stufe.zahl=0; stufe.neu=false; }
    for(let i=0;i<stuecke.length;i++) {
      const {x,y,z,dx,dz,radius}=stuecke[i];
      kugel.center.set(x,y,z);
      kugel.radius=radius;
      if(!sicht.intersectsSphere(kugel)) continue;
      const d=k.distanceTo(kugel.center);
      for(const stufe of stufen) {
        if(d+radius<=stufe.ab || d-radius>=stufe.bis) continue;
        const j=stufe.zahl++, n=stufe.n;
        if(j<n.count && n.instanceColor!.getX(j)===i) continue;
        n.setMatrixAt(j,matrix.makeTranslation(x,y,z));
        n.instanceColor!.setXYZ(j,i,dx,dz);
        stufe.neu=true;
      }
    }
    for(const {n,zahl,neu} of stufen) {
      n.visible=zahl>0; n.count=zahl;
      if(neu) for(const p of [n.instanceMatrix,n.instanceColor!]) {
        p.clearUpdateRanges();
        p.addUpdateRange(0,zahl*p.itemSize);
        p.needsUpdate=true;
      }
    }
  },entsorge() {
    feld.dispose();
    for(const {n} of stufen) { n.geometry.dispose(); n.material.dispose(); n.dispose(); }
  }};
}
