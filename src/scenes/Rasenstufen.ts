/** D1635. Ein Instanzpuffer je Entfernung. Die Standortdaten bleiben
 * beim Gehen auf der GPU, nur die Auswahl der Rasenstücke wandert mit. */
import { mitLiegegras } from '../world/grasfluss.js';
import * as T from 'three';
import dorf from '../../content/dorfheute.json';
import { PHYSIK_AKTIV } from '../engine/physik.js';
import { RASENWECHSEL } from '../world/dorfwiese.js';
import { DORF_GRAS } from '../world/dorfheute.js';
import { mitRegenfilm } from '../world/regenmaterial.js';
import { EINSTAND, halmstreifen, rasenfeld, rasenplatz, rasenvorlagen, RASENRASTER, type Dorfstueck, type Rasenort } from '../world/dorfrasen.js';
import { mitWindfeld, WIND_GLSL } from '../world/windfeld.js';
import { mitKameralaub } from '../world/kameralaub.js';

const { halme, wechselM, wechselTempoM } = dorf.muster.wiese.rasen;
const grenzen = (i:number,teil:'anfang'|'ende'|'ganz') => {
  const [a,b]=wechselM[i], mitte=(a+b)/2;
  return [teil==='ende'?mitte:a,teil==='anfang'?mitte:b].map(m=>m.toFixed(2)).join(',');
};

function streifen(stufe:number, einzeln=false) {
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
  if(einzeln && stufe<2) {
    // Letzte Querschnitte fallen auf die Spitze der Folgestufe.
    // Auslaufende Halme werden schmaler, ihre Wurzeln bleiben stehen.
    const ziel=halmstreifen(stufe+1), folge:number[]=[];
    for(let i=0;i<halme[stufe];i++) for(let j=0;j<profil.length;j++) {
      if(i<halme[stufe+1]) folge.push(...ziel[Math.min(j,ziel.length-1)]);
      else folge.push(0,profil[j][1],profil[j][2]);
    }
    netz.setAttribute('folge',new T.Float32BufferAttribute(folge,3));
  }
  return netz;
}

function halmlicht(stufe:number, feld:T.DataTexture, zeit:{value:number},dorfweit=false, einzeln=false) {
  const m=dorfweit ? new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,specular:0}) :
    new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  m.customProgramCacheKey=()=>(einzeln?'dorfrasen1700-':dorfweit?'dorfrasen17-':'dorfrasen14-')+stufe;
  m.onBeforeCompile=shader=>{
    mitWindfeld(shader);
    shader.uniforms.uZeit=zeit;
    shader.uniforms.uWurzeln={value:feld};
    const kopf='varying float vSpitze;\n';
    const form=einzeln && stufe<2, punkt=form?'profil':'position';
    const band=wechselTempoM[stufe].map(x=>x.toFixed(2)).join(',');
    shader.vertexShader=(form?'attribute vec3 folge;\n':'')+(dorfweit?'attribute vec3 wuchs;\n':'')+kopf+'uniform float uZeit; uniform highp sampler2D uWurzeln; attribute float blatt;\n'+shader.vertexShader
      .replace('#include <color_vertex>',`
        ivec2 adresse = ivec2(int(blatt)*2,int(instanceColor.r));
        vec4 fuss = texelFetch(uWurzeln,adresse,0);${dorfweit ? `
        if (fuss.y >= wuchs.y) { gl_Position = vec4(2.,2.,2.,1.); return; }
        fuss.y = dot(fuss.xz,instanceColor.gb) - ${EINSTAND};
        fuss.w = mix(${dorf.muster.wiese.kurzhalmM.join(',')},clamp(wuchs.x+fuss.w,0.,1.)) + ${EINSTAND};` : ''}
        vec3 wurzel = instanceMatrix[3].xyz + fuss.xyz;${form ? `
        // Ein gemeinsamer Abstand wie bei der Wahl des Instanzpuffers.
        float wechsel = smoothstep(${band},distance(instanceMatrix[3].xyz,cameraPosition));
        vec3 profil = mix(position,folge,wechsel);
        float anteil = 1.;` : einzeln ? `
        float anteil = 1. - smoothstep(${band},distance(wurzel,cameraPosition));` : `
        float abstand = distance(wurzel,cameraPosition);
        // Durchgehende Halme erreichen in der Folgestufe erst volle Höhe.
        // Dann geht ihre alte Form zurück. Sonst halbiert sich die Silhouette.
        float anteil = 1. - smoothstep(${grenzen(stufe,'ganz')},abstand);
        ${stufe<2 ? `if (blatt < ${halme[stufe+1]}.0) anteil = 1. - smoothstep(${grenzen(stufe,'ende')},abstand);` : ''}
        ${stufe ? `anteil *= smoothstep(${grenzen(stufe-1,'anfang')},abstand);` : ''}`}
        if (fuss.w <= 0. || anteil <= 0.) { gl_Position = vec4(2.,2.,2.,1.); return; }
        vec4 trieb = texelFetch(uWurzeln,adresse+ivec2(1,0),0);${dorfweit ? `
        trieb.z *= fuss.w - ${EINSTAND};
        anteil *= wuchs.z;` : ''}
        vSpitze = ${punkt}.y;
        vColor = vec4(color * vec3(1.+.4*trieb.w,1.-.09*trieb.w,1.+.08*trieb.w),1.);${form ? `
        vColor.rgb *= (1.+profil.y)/(1.+position.y);` : ''}
      `)
      .replace('#include <beginnormal_vertex>',`
        vec2 hang = instanceColor.gb;
        vec3 objectNormal = normalize(vec3(-hang.x,1.,-hang.y)+.22*vec3(trieb.x,0.,trieb.y));
      `)
      .replace('#include <begin_vertex>',`
        float h = fuss.w * ${punkt}.y * anteil;
        vec2 quer = vec2(-trieb.y,trieb.x)*${punkt}.x;
        vec2 versatz = quer + trieb.xy * (trieb.z * ${punkt}.z * anteil);
        float boe = ${PHYSIK_AKTIV ? 'windlast(wurzel.xz)' : '.5+.5*sin(dot(wurzel.xz,'+WIND_GLSL+')*.34-uZeit*1.4)'};
        vec2 wind = ${WIND_GLSL} * (.352 * boe * h*h);
        versatz += wind;
        vec3 transformed = fuss.xyz + vec3(versatz.x,h+dot(quer,hang),versatz.y);${dorfweit ? `
        // Anschlüsse der vorhandenen Regenlast am bewegten Blatt.
        vec2 ort = wurzel.xz;
        float breite = ${form?'position.x == 0. ? 1. : profil.x / position.x':'1.'}, y = ${punkt}.y, hoehe = fuss.w * anteil;
        vec2 biege = (versatz-quer) / max(.0001,hoehe);` : ''}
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
  return mitLiegegras(dorfweit ? mitRegenfilm(m,'gras') : m, 'rasen', EINSTAND);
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

/** Eine 8 × 8 Stücke große Gruppe ist knapp 3 m breit. Die Kamera
 * bekommt zuerst die nächsten Gruppen. Nur neue Gruppen beproben
 * Gelände und Wege, auch nach einem Wechsel der Blickrichtung. */
export function baueDorfrasen(ort:Rasenort,zeit:{value:number},einzeln=DORF_GRAS) {
  const gruppe=new T.Group();
  const feld=new T.DataTexture(rasenvorlagen(),2*halme[0],32,T.RGBAFormat,T.FloatType);
  feld.needsUpdate=true;
  const belegt=new Uint8Array(256*256);
  const wechsel=new T.DataTexture(belegt,256,256,T.RedFormat);
  const baender=einzeln ? wechselTempoM : wechselM;
  const stufen=halme.map((_,i)=>{
    const bis=baender[i][1], ab=i?baender[i-1][0]:0;
    // Volle Kreisscheibe einschließlich Rand, auch bei Blick senkrecht nach unten.
    const platz=Math.ceil(Math.PI*((bis+1)/RASENRASTER)**2);
    const netz=streifen(i,einzeln);
    const wuchs=new T.InstancedBufferAttribute(new Float32Array(platz*3),3).setUsage(T.DynamicDrawUsage);
    netz.setAttribute('wuchs',wuchs);
    const n=new T.InstancedMesh(netz,halmlicht(i,feld,zeit,true,einzeln),platz);
    n.name=['DorfrasenNah','DorfrasenMittel','DorfrasenFern'][i];
    n.castShadow=false; n.receiveShadow=true; n.frustumCulled=false;
    n.instanceMatrix.setUsage(T.DynamicDrawUsage);
    n.instanceColor=new T.InstancedBufferAttribute(new Float32Array(platz*3),3).setUsage(T.DynamicDrawUsage);
    n.count=0;
    gruppe.add(n);
    // Nur der Übergang zur Graskarte rechnet je Wurzel. Bei bis zu 45°
    // Hangneigung ist der Abstand zum Stückmittel höchstens Raster + Einstand.
    const vorlauf=einzeln ? (i===2 ? RASENRASTER+EINSTAND : 0) : .38;
    return {n,wuchs,ab:einzeln ? 0 : Math.max(0,ab-.38)**2,bis:(bis+vorlauf)**2,
      von:0,bisSlot:0};
  });

  const breite=8*RASENRASTER, weit=baender[2][1], ring=Math.ceil((weit+1)/breite);
  const reihenfolge:{i:number;j:number;r2:number}[]=[];
  for(let i=-ring;i<=ring;i++) for(let j=-ring;j<=ring;j++)
    if(i*i+j*j <= (weit/breite+1.6)**2) reihenfolge.push({i,j,r2:i*i+j*j});
  reihenfolge.sort((a,b)=>a.r2-b.r2);
  const pv=new T.Matrix4(), zuletzt=new T.Matrix4(), sicht=new T.Frustum(), kugel=new T.Sphere();
  type Kachel={i:number;j:number;stuecke:Dorfstueck[];luecken:number[];huelle:T.Sphere;anteil:number};
  const kacheln=new Map<number,Kachel>();
  const schluessel=(i:number,j:number)=>i*65536+j;
  const zeile=(i:number,j:number)=>(i&255)+256*(j&255);
  function baue(i:number,j:number) {
    const stuecke:Dorfstueck[]=[],luecken:number[]=[];
    const huelle=new T.Sphere();
    let ortsnummer=0;
    const luecke=()=>luecken.push(ortsnummer);
    for(let a=8*i;a<8*i+8;a++) for(let b=8*j;b<8*j+8;b++) {
      ortsnummer=zeile(a,b);
      const p=rasenplatz(ort,a,b,luecke);
      if(!p) continue;
      stuecke.push(p);
      huelle.expandByPoint(kugel.center.set(p.x,p.y+.12,p.z));
    }
    huelle.radius+=.7;
    kacheln.set(schluessel(i,j),{i,j,stuecke,luecken,huelle,anteil:0});
  }
  let x=Infinity,z=Infinity,stand=-1,naechste=0;
  return {gruppe,sichte(kamera:T.Camera) {
    RASENWECHSEL.value=wechsel;
    const k=kamera.position;
    let neu=false;
    if(Math.floor(k.x/breite)!==x || Math.floor(k.z/breite)!==z) {
      x=Math.floor(k.x/breite); z=Math.floor(k.z/breite);
      naechste=0;
      for(const [id,q] of kacheln) if((q.i-x)**2+(q.j-z)**2>(weit/breite+1.6)**2) {
        for(const p of q.stuecke) belegt[zeile(p.i,p.j)]=0;
        for(const n of q.luecken) belegt[n]=0;
        kacheln.delete(id); neu=true;
      }
    }
    // Setzung D1700: im kleineren Kreis zwei statt vier Gruppen,
    // nach jeder Gruppe die Frist prüfen.
    if(naechste<reihenfolge.length) {
      const ende=performance.now()+(einzeln ? .4 : .75);
      let rest=einzeln?2:4;
      while(naechste<reihenfolge.length) {
        const d=reihenfolge[naechste++], i=x+d.i,j=z+d.j;
        if(kacheln.has(schluessel(i,j))) continue;
        baue(i,j);
        if(!--rest || performance.now()>=ende) break;
      }
    }
    for(const q of kacheln.values()) if(q.anteil<1) {
      q.anteil=Math.min(1,q.anteil+1/12);
      const wert=Math.round(q.anteil*255);
      for(const p of q.stuecke) belegt[zeile(p.i,p.j)]=wert;
      for(const n of q.luecken) belegt[n]=wert;
      if(q.stuecke.length || q.luecken.length) neu=true;
    }
    if(neu) wechsel.needsUpdate=true;
    pv.multiplyMatrices(kamera.projectionMatrix,kamera.matrixWorldInverse);
    if(!neu && zuletzt.equals(pv) && stand===ort.zugaenge.stand) return;
    stand=ort.zugaenge.stand;
    zuletzt.copy(pv);
    sicht.setFromProjectionMatrix(pv);
    for(const stufe of stufen) {
      stufe.n.count=0;
      stufe.von=Infinity;
      stufe.bisSlot=0;
    }
    for(const q of kacheln.values()) {
      if(!q.stuecke.length || !sicht.intersectsSphere(q.huelle)) continue;
      for(const p of q.stuecke) {
        kugel.center.set(p.x,p.y+.12,p.z);
        kugel.radius=p.radius;
        if(!sicht.intersectsSphere(kugel) || ort.zugaenge.belegt(p.i,p.j)) continue;
        const d=(k.x-p.x)**2+(k.y-p.y)**2+(k.z-p.z)**2;
        for(const stufe of stufen) {
          const {n,ab,bis,wuchs}=stufe;
          if(d<ab || d>bis) continue;
          // Alle Matrizen sind schon Einheitsmatrizen. Nur den Ortsvektor
          // schreiben, auch wenn am Hang sehr viele Stücke im Bild stehen.
          const j=n.count++, start=16*j+12, m=n.instanceMatrix.array;
          // rasenplatz rundet x und z vor der Geländeprobe auf Float32.
          // Wuchs und Form gehören fest zur Zelle.
          if(einzeln && m[start]===p.x && m[start+2]===p.z && m[start+1]===Math.fround(p.y)
            && wuchs.getZ(j)===Math.fround(q.anteil)) break;
          m[start]=p.x; m[start+1]=p.y; m[start+2]=p.z;
          n.instanceColor!.setXYZ(j,p.form,p.dx,p.dz);
          wuchs.setXYZ(j,p.zug,p.dichte,q.anteil);
          if(einzeln) {
            stufe.von=Math.min(stufe.von,j);
            stufe.bisSlot=j+1;
            break;
          }
        }
      }
    }
    for(const {n,wuchs,von,bisSlot} of stufen) {
      n.visible=n.count>0;
      if(einzeln && !bisSlot) continue;
      if(n.visible) for(const p of [n.instanceMatrix,n.instanceColor!,wuchs]) {
        if(einzeln) {
          // Erst der Renderer leert den Bereich. Bis dahin auch Änderungen
          // einer früheren Auswahl behalten (etwa bei verdeckter Gruppe).
          const offen=p.updateRanges[0], beginn=von*p.itemSize, ende=bisSlot*p.itemSize;
          if(offen) {
            const start=Math.min(offen.start,beginn);
            offen.count=Math.max(offen.start+offen.count,ende)-start;
            offen.start=start;
          } else p.addUpdateRange(beginn,ende-beginn);
        } else {
          p.clearUpdateRanges();
          p.addUpdateRange(0,n.count*p.itemSize);
        }
        p.needsUpdate=true;
      }
    }
  },entsorge() {
    if(RASENWECHSEL.value===wechsel) RASENWECHSEL.value=null;
    wechsel.dispose(); feld.dispose(); kacheln.clear();
    for(const {n} of stufen) { n.geometry.dispose(); n.material.dispose(); n.dispose(); }
  }};
}
