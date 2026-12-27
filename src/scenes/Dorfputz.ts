/** D1635. Ein gemeinsamer Schnittpuffer. Die Außenwand bleibt im Kachelnetz.
 * Bei Ausfall des Puffers bleibt die gezeichnete Schicht geschlossen. */
import * as T from 'three';
import dorf from '../../content/dorfheute.json';
import { bruchkarte, formen, sektoren, type Putzstelle } from '../world/dorfkalk.js';
import type { Dorfgruppe } from '../world/dorfteil.js';

import { ladeBild } from '../world/bildspeicher.js';
import { KALK_FELD as k, KALK_M, ALT_M, FUGE_ALT, aufbau } from '../world/putzbruch.js';
import { unterputzTon, kalkWert, putzfotos } from './Putzrelief.js';

const weit=dorf.muster.detailM[1];
export function schnitte(material:T.Material) {
  // 32 Seiten, je zwei Dreiecke Flanke und eines Unterputz. Der kleine
  // Übergriff unter den Anstrich fängt die Rundung der Weltkoordinaten ab.
  const g=new T.BufferGeometry(), max=192;
  const ring=bruchkarte(), je=1+2*sektoren;
  const dx=ring.map((r,j)=>r*Math.cos(2*Math.PI*j/sektoren));
  const dy=ring.map((r,j)=>r*Math.sin(2*Math.PI*j/sektoren));
  const pos=new T.BufferAttribute(new Float32Array(max*je*3),3);
  const normal=new T.BufferAttribute(new Float32Array(max*je*3),3);
  const farbe=new T.BufferAttribute(new Float32Array(max*je*3).fill(1),3);
  const uv=new T.BufferAttribute(new Float32Array(max*je*3),3);
  const zustand=new T.BufferAttribute(new Float32Array(max*je*2),2);
  const nullen=new T.BufferAttribute(new Float32Array(max*je),1);
  g.setAttribute('position',pos).setAttribute('normal',normal).setAttribute('color',farbe)
    .setAttribute('raumUv',uv).setAttribute('zustand',zustand).setAttribute('laibung',new T.BufferAttribute(new Float32Array(max*je*3),3))
    .setAttribute('glut',nullen).setAttribute('rolle',nullen);
  const index:number[]=[];
  for(let n=0;n<max;n++) for(let i=0;i<sektoren;i++) {
    const m=n*je,a=m+1+i*2,b=m+1+((i+1)%sektoren)*2;
    index.push(m,a,b,a,a+1,b+1,a,b+1,b);
  }
  g.setIndex(index);
  const netz=new T.Mesh(g,material);
  netz.name='Unterputz im Dorf';
  netz.receiveShadow=true;
  netz.frustumCulled=false;
  netz.visible=false;
  const ort=new T.Vector3(Infinity,0,0);
  let stand=-1;
  const reichweite=material.userData.kalkNah as {value:number}|undefined;
  const auswahl:Putzstelle[]=[];
  function aktualisiere(q:{je:Map<string,Dorfgruppe[]>;stand:number},kamera:T.Camera) {
    if(!reichweite || (stand===q.stand && ort.distanceToSquared(kamera.position)<1)) return;
    stand=q.stand;
    ort.copy(kamera.position);
    auswahl.length=0;
    // Ein Meter Nachlauf und ein Meter Reserve für das ganze Feld.
    const d=(s:Putzstelle)=>Math.hypot(s.x-ort.x,s.y-ort.y,s.z-ort.z);
    for(const gruppen of q.je.values()) for(const gruppe of gruppen) {
      if(!gruppe.putz || Math.hypot(gruppe.x-ort.x,gruppe.z-ort.z)>weit+2+(gruppe.radius??0)) continue;
      for(const s of gruppe.putz) {
        // Von der Rückseite wird die Wand ohnehin verworfen.
        if((ort.x-s.x)*s.nx+(ort.z-s.z)*s.nz < -1) continue;
        if(d(s)<weit+2) auswahl.push(s);
      }
    }
    if(auswahl.length>max) auswahl.sort((a,b)=>d(a)-d(b));
    // Nie ein Loch ohne Grund öffnen, auch wenn zu viele Wände zusammenkommen.
    reichweite.value=auswahl.length>max?Math.max(0,d(auswahl[max])-2):weit;
    const anzahl=Math.min(max,auswahl.length);
    netz.visible=anzahl>0;
    for(let n=0;n<anzahl;n++) {
      const s=auswahl[n];
      const ecke=(i:number,u:number,v:number,tief:number)=>{
        pos.setXYZ(i,s.x+u*s.nz,s.y+v,s.z-u*s.nx);
        normal.setXYZ(i,s.nx,0,s.nz);
        // Der ganzzahlige Zweierschritt kodiert die Kartenzeile.
        // Die letzte Einheit ist nur im Vertexshader die Schichttiefe.
        uv.setXYZ(i,u/s.halb,v/s.hoch,64+2*s.form+tief);
        zustand.setXY(i,s.stufe+.5,s.y+v-s.grund);
      };
      ecke(n*je,0,0,1);
      for(let j=0;j<sektoren;j++) {
        const k=s.form*sektoren+j,i=n*je+1+2*j;
        const u=dx[k]*s.halb,v=dy[k]*s.hoch;
        ecke(i,u*.975,v*.975,1);
        ecke(i+1,u*1.018,v*1.018,0);
      }
    }
    g.setDrawRange(0,anzahl*sektoren*9);
    for(const a of [pos,normal,uv,zustand]) {
      a.clearUpdateRanges();
      if(anzahl) { a.addUpdateRange(0,anzahl*je*a.itemSize); a.needsUpdate=true; }
    }
  }
  return {netz,aktualisiere,freigeben() { if(reichweite) reichweite.value=0; g.dispose(); }};
}

// Dieselben Quellen und dasselbe Fenster im Kalkscan wie an der Halle.
export function kalkvorrat(m:T.Material) {
  const bereit={value:false};
  const uKalkNah=m.userData.kalkNah={value:0};
  let fertig=0;
  const bilder=[0,1,3,4].map(i=>{
    const t=ladeBild(putzfotos[i],()=>{bereit.value=++fertig===4;});
    t.wrapS=t.wrapT=T.RepeatWrapping;
    if(i%3===0) { t.colorSpace=T.SRGBColorSpace; t.anisotropy=4; }
    return t;
  });
  m.addEventListener('dispose',()=>bilder.forEach(t=>t.dispose()));
  return {uKalkNah,uKalkBereit:bereit,uBruch:{value:bruchkarte()},uKalk:{value:bilder[0]},
    uKalkN:{value:bilder[1]},uAltKalk:{value:bilder[2]},uAltKalkN:{value:bilder[3]}};
}

export const KALK_VERTEX=/* glsl */`
  if (raumUv.z>63.5 && rolle==0.) {
    float tiefe=1.-smoothstep(${dorf.muster.detailM[0].toFixed(2)},${weit.toFixed(2)},distance(cameraPosition,position));
    transformed-=normal*(${aufbau.oberM}*mod(raumUv.z,2.)*tiefe);
  }`;
export const KALK_PARS=/* glsl */`
  uniform sampler2D uKalk,uKalkN,uAltKalk,uAltKalkN;
  uniform bool uKalkBereit;
  uniform float uKalkNah;
  uniform vec4 uBruch[${formen*sektoren/4}];
  // Exakter Strahlschnitt zwischen den zwei Stützstellen der Nahgeometrie.
  float bruchrand(vec2 p,int form) {
    const float schritt=${2*Math.PI/sektoren};
    float a=atan(p.y,p.x+.000001)/schritt;
    float f=fract(a)*schritt;
    int i=int(mod(floor(a),${sektoren}.0));
    int j=(i+1)%${sektoren};
    int start=form*${sektoren/4};
    float r=uBruch[start+i/4][i%4],s=uBruch[start+j/4][j%4];
    return length(p)-r*s*sin(schritt)/(s*sin(schritt-f)+r*sin(f));
  }
`;

// Am Spielbild eingestellt (27.12.2026): Die Hausfarbe steckt schon in vColor.
// Der Hallenton obendrauf färbte das ganze Dorf orange.
const wandTon=[1.29,1.25,1.07] as const;
const scanFarbe=.1, hausFarbe=.5, altAb=.6;
export const KALK_FARBE=/* glsl */`
  vec3 kalkNormale=vHausNormal;
  if (dorfKalk) {
    vec2 p=vec2(dot(vHausPos,scanT),vHausPos.y);
    vec2 dx=dFdx(p),dy=dFdy(p);

    bool schnitt=vRaumUv.z>63.5;
    float randAbstand=1.e4,kern=schnitt?1.:0.;
    vec2 q=vRaumUv.xy;
    float breite=max(.002,max(length(dFdx(q)),length(dFdy(q))));
    if (vRaumUv.z>15.5 && dot(q,q)<1.1) {
      randAbstand=bruchrand(q,schnitt?int((vRaumUv.z-63.5)*.5):int(vRaumUv.z-15.5));
      if (!schnitt) kern=1.-smoothstep(-.5*breite,.5*breite,randAbstand);
    }
    const mat2 dreh=mat2(${k.cos},-${k.sin},${k.sin},${k.cos});
    const vec2 span=vec2(${k.breite},${k.hoehe});
    const float meter=${KALK_M},altM=${ALT_M};
    vec2 t=2.*fract(dreh*p/(2.*span*meter))-1.;
    vec2 uv=vec2(${k.u},${k.v})+span*abs(t);
    vec2 gx=sign(t)*(dreh*dx)/meter,gy=sign(t)*(dreh*dy)/meter;
    vec2 alt=p/altM+vec2(.37,.61);
    float w=.5+.48*sin(1.13*p.x+.56*p.y)+.37*cos(.82*p.x-1.42*p.y);
    w=(.05+.75*smoothstep(${altAb},1.15,w))*smoothstep(${FUGE_ALT.innen},${FUGE_ALT.aussen},abs(fract(alt.x)-${FUGE_ALT.mitte}));
    vec3 anstrich=vec3(.76);
    vec3 korn=vec3(0.,0.,1.);
    if(uKalkBereit) {
      anstrich=mix(textureGrad(uKalk,uv,gx,gy).rgb*${kalkWert},textureGrad(uAltKalk,alt,dx/altM,dy/altM).rgb,w);
      korn=textureGrad(uKalkN,uv,gx,gy).xyz*2.-1.;
      korn.xy=(korn.xy*sign(t))*dreh;
      korn=mix(korn,textureGrad(uAltKalkN,alt,dx/altM,dy/altM).xyz*2.-1.,w);
    }
    // Der Scan liefert Zeichnung und nur wenig eigenen Ton. Auf Entfernung tritt sie
    // zurück, sonst reiht sich die Kachel auf großen Wänden zu einem Muster.
    anstrich=mix(vec3(dot(anstrich,vec3(.2126,.7152,.0722))),anstrich,${scanFarbe});
    float fern=smoothstep(5.,22.,length(vViewPosition));
    float wolke=sin(.71*p.x+1.3*sin(.43*p.y+vHausPos.z*.11))*sin(.59*p.y-.37*p.x+1.7);
    anstrich=mix(anstrich,vec3(.55),.72*fern)*(1.+.07*wolke);
    float feuchte=(1.-smoothstep(.06,.68+.23*w,vHoehe))*(.21+.08*floor(vZustand.x));
    if(abs(vRaumUv.z-10.)<.1) feuchte+=.27*(1.-smoothstep(.04,.18+.12*w,abs(q.x)))
      *smoothstep(-3.,0.,q.y)*(1.-smoothstep(0.,.04,q.y));
    vec3 haus=mix(vec3(dot(vColor.rgb,vec3(.2126,.7152,.0722))),vColor.rgb,${hausFarbe});
    vec3 ton=haus*vec3(${wandTon.map(x=>x.toFixed(2)).join(",")})*anstrich*(1.-feuchte-.055*floor(vZustand.x));
    if(abs(vRaumUv.z-9.)<.1) ton*=mix(vec3(.64,.67,.71),vec3(.29,.41,.19),1.-smoothstep(0.,.15,vHoehe));
    float grau=mix(.63,dot(anstrich,vec3(.2126,.7152,.0722)),.36);
    vec3 sand=mix(vec3(${(unterputzTon[0]*.2126+unterputzTon[1]*.7152+unterputzTon[2]*.0722).toFixed(3)}),vec3(${unterputzTon.join(",")}),.8)*grau*.95;
    float lippe=1.-smoothstep(.0,.025+breite*.45,abs(randAbstand));
    diffuseColor.rgb=mix(ton,sand,kern)*(1.-.39*lippe);
    vec2 kante=q*lippe*.72;
    korn.xy=.85*korn.xy-kante;
    kalkNormale=normalize(scanT*korn.x+scanB*korn.y+scanN*korn.z);
    efeuDeckung=0.;
    if (schnitt && length(vViewPosition)>=uKalkNah) discard;
    if (!schnitt && randAbstand<0. && length(vViewPosition)<uKalkNah) discard;
  }`;
